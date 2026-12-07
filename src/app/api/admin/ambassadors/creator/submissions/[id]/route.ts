import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/server'
import { withRequestLogging } from '@/lib/logging/adminRequestLogger'
import { requireAdmin } from '@/lib/auth/requireAdmin'
import { loadCurrentSeason } from '@/lib/ambassadors/season'
import { decideCreatorSubmission, type DecideFailure } from '@/lib/ambassadors/creator/decisions'
import { loadCreatorRules } from '@/lib/ambassadors/creator/loadCreatorRules'
import { reconcileCreatorRewards } from '@/lib/ambassadors/creator/rewards'
import { creatorDecisionSchema } from '@/lib/ambassadors/creator/schemas'

export const runtime = 'nodejs'

const FAILURES: Record<DecideFailure, { status: number; error: string }> = {
  NOT_FOUND: { status: 404, error: 'Soumission introuvable.' },
  ALREADY_DECIDED: { status: 409, error: 'Cette soumission a déjà été traitée.' },
}

async function handlePatch(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdmin(request)
    if (!auth.ok) return auth.response

    const { id } = await params
    const parsed = creatorDecisionSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Données invalides', details: parsed.error.issues }, { status: 400 })

    const admin = supabaseAdmin()
    const result = await decideCreatorSubmission(admin, { submissionId: id, actorProfileId: auth.user.id, input: parsed.data })
    if (!result.ok) {
      const failure = FAILURES[result.reason]
      return NextResponse.json({ error: failure.error }, { status: failure.status })
    }

    // Rewards follow the points. A failure here is retried by the next decision or bonus (idempotent).
    let newRewardLevels: number[] = []
    if (parsed.data.decision === 'approve') {
      try {
        const season = await loadCurrentSeason(admin)
        const rules = await loadCreatorRules(admin, result.submission.program_year)
        newRewardLevels = await reconcileCreatorRewards(admin, {
          ambassadorId: result.submission.ambassador_id,
          programYear: result.submission.program_year,
          rules,
          seasonEndsAt: season.endsAt,
        })
      } catch (rewardError) {
        console.error('[admin creator decision] reward reconcile error', rewardError)
      }
    }
    return NextResponse.json({ submission: result.submission, replayed: result.replayed, new_reward_levels: newRewardLevels })
  } catch (error) {
    console.error('[admin creator decision] unexpected error', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}

export const PATCH = withRequestLogging(handlePatch, { actionType: 'Décision contenu créateur admin' })
