import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/server'
import { withRequestLogging } from '@/lib/logging/adminRequestLogger'
import { requireAdmin } from '@/lib/auth/requireAdmin'
import { loadCurrentSeason } from '@/lib/ambassadors/season'
import { decideCreatorSubmission, type DecideFailure } from '@/lib/ambassadors/creator/decisions'
import { loadCreatorRules } from '@/lib/ambassadors/creator/loadCreatorRules'
import { reconcileCreatorRewards } from '@/lib/ambassadors/creator/rewards'
import { creatorDecisionSchema } from '@/lib/ambassadors/creator/schemas'
import { loadAmbassadorIdentities } from '@/lib/ambassadors/creator/admin'
import { sendCreatorDecisionEmail } from '@/lib/ambassadors/creator/emails'
import type { CreatorSubmission } from '@/lib/ambassadors/creator/types'

export const runtime = 'nodejs'

const FAILURES: Record<DecideFailure, { status: number; error: string }> = {
  NOT_FOUND: { status: 404, error: 'Soumission introuvable.' },
  ALREADY_DECIDED: { status: 409, error: 'Cette soumission a déjà été traitée.' },
}

/** Names of the rewards this decision created, read back from their rows (recurring levels included). */
async function loadRewardNames(admin: ReturnType<typeof supabaseAdmin>, submission: CreatorSubmission, levels: number[]): Promise<string[]> {
  if (levels.length === 0) return []
  const { data, error } = await admin
    .from('ambassador_creator_rewards')
    .select('reward_level, reward_name')
    .eq('ambassador_id', submission.ambassador_id)
    .eq('program_year', submission.program_year)
    .in('reward_level', levels)
    .order('reward_level', { ascending: true })
  if (error) throw error
  return (data ?? []).map((row) => String(row.reward_name))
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
    let unlockedRewards: string[] = []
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
        unlockedRewards = await loadRewardNames(admin, result.submission, newRewardLevels)
      } catch (rewardError) {
        console.error('[admin creator decision] reward reconcile error', rewardError)
      }
    }

    // A replay was already announced. The decision is saved: a mail failure is only logged.
    if (!result.replayed) {
      try {
        const identity = (await loadAmbassadorIdentities(admin, [result.submission.ambassador_id])).get(result.submission.ambassador_id)
        if (identity?.ambassadorEmail) {
          await sendCreatorDecisionEmail({ to: identity.ambassadorEmail, firstName: identity.firstName, submission: result.submission, unlockedRewards })
        }
      } catch (emailError) {
        console.error('[admin creator decision] ambassador email error', emailError)
      }
    }
    return NextResponse.json({ submission: result.submission, replayed: result.replayed, new_reward_levels: newRewardLevels })
  } catch (error) {
    console.error('[admin creator decision] unexpected error', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}

export const PATCH = withRequestLogging(handlePatch, { actionType: 'Décision contenu créateur admin' })
