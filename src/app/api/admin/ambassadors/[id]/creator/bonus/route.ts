import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/server'
import { withRequestLogging } from '@/lib/logging/adminRequestLogger'
import { requireAdmin } from '@/lib/auth/requireAdmin'
import { loadCurrentSeason } from '@/lib/ambassadors/season'
import { grantCreatorBonus } from '@/lib/ambassadors/creator/decisions'
import { loadCreatorRules } from '@/lib/ambassadors/creator/loadCreatorRules'
import { loadCreatorTotal, reconcileCreatorRewards } from '@/lib/ambassadors/creator/rewards'
import { creatorBonusSchema } from '@/lib/ambassadors/creator/schemas'

export const runtime = 'nodejs'

async function handlePost(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdmin(request)
    if (!auth.ok) return auth.response

    const { id } = await params
    const parsed = creatorBonusSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Données invalides', details: parsed.error.issues }, { status: 400 })

    const admin = supabaseAdmin()
    const { data: ambassador, error: ambassadorError } = await admin.from('ambassadors').select('id').eq('id', id).maybeSingle()
    if (ambassadorError) throw ambassadorError
    if (!ambassador) return NextResponse.json({ error: 'Ambassadeur introuvable.' }, { status: 404 })

    const season = await loadCurrentSeason(admin)
    const { replayed } = await grantCreatorBonus(admin, {
      ambassadorId: id,
      programYear: season.season,
      actorProfileId: auth.user.id,
      input: parsed.data,
    })

    const rules = await loadCreatorRules(admin, season.season)
    const newRewardLevels = await reconcileCreatorRewards(admin, {
      ambassadorId: id,
      programYear: season.season,
      rules,
      seasonEndsAt: season.endsAt,
    })
    const totalPoints = await loadCreatorTotal(admin, id, season.season)
    return NextResponse.json({ replayed, total_points: totalPoints, new_reward_levels: newRewardLevels, program_year: season.season })
  } catch (error) {
    console.error('[admin creator bonus] unexpected error', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}

export const POST = withRequestLogging(handlePost, { actionType: 'Bonus points créateur admin' })
