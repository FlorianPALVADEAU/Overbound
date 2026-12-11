import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { loadCurrentSeason } from '@/lib/ambassadors/season'
import { formatProfileName } from '@/lib/account/profile'
import type { CreatorClaimResponse } from '@/lib/ambassadors/creator/apiTypes'
import {
  attachCodeToReward,
  claimCreatorReward,
  createCreatorDiscountCode,
  releaseCreatorRewardClaim,
  type CreatorClaimFailure,
} from '@/lib/ambassadors/creator/claim'
import { loadCreatorRules } from '@/lib/ambassadors/creator/loadCreatorRules'
import { resolveCreatorAmbassador } from '@/lib/ambassadors/creator/resolveCreatorAmbassador'
import { sendCreatorClaimTeamEmail } from '@/lib/ambassadors/creator/emails'

export const runtime = 'nodejs'

const bodySchema = z.object({ reward_level: z.number().int().positive() })

const FAILURES: Record<CreatorClaimFailure, { status: number; error: string }> = {
  NOT_FOUND: { status: 404, error: 'Ce palier n’est pas encore débloqué.' },
  EXPIRED: { status: 409, error: 'Cette récompense a expiré à la fin de la saison.' },
  NOT_CLAIMABLE: { status: 409, error: 'Cette récompense ne peut pas être réclamée.' },
}

export async function POST(request: NextRequest) {
  try {
    const parsed = bodySchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'reward_level invalide.' }, { status: 400 })

    const auth = await resolveCreatorAmbassador()
    if (!auth.ok) return auth.response
    const { admin, ambassadorId, userId, email, profile } = auth.session

    const season = await loadCurrentSeason(admin)
    const now = new Date()
    const claim = await claimCreatorReward(admin, { ambassadorId, programYear: season.season, rewardLevel: parsed.data.reward_level, now })
    if (!claim.ok) {
      const failure = FAILURES[claim.reason]
      return NextResponse.json({ error: failure.error }, { status: failure.status })
    }

    const identity = { ambassadorId, name: formatProfileName(profile) || email || userId, email: email ?? 'email_inconnu' }
    const release = (reason: string) =>
      releaseCreatorRewardClaim(admin, claim.reward.id).catch((releaseError) => console.error(`[creator claim] release error (${reason})`, releaseError))

    if (claim.reward.kind === 'discount_code') {
      try {
        const { levels } = await loadCreatorRules(admin, season.season)
        const level = levels.find((item) => item.reward_level === claim.reward.reward_level)
        if (!level) throw new Error(`creator level ${claim.reward.reward_level} missing from the ladder`)
        const code = await createCreatorDiscountCode(admin, { level, now, seasonEndsAt: season.endsAt })
        const reward = await attachCodeToReward(admin, { rewardId: claim.reward.id, promoCodeId: code.id, now })
        // The code is already handed over: the team mail only informs, so its failure is logged, not returned.
        await sendCreatorClaimTeamEmail({ ambassador: identity, reward, promoCode: code.code }).catch((emailError) =>
          console.error('[creator claim] team email error (code)', emailError),
        )
        const body: CreatorClaimResponse = { reward, promoCode: { code: code.code, expiresAt: code.expiresAt } }
        return NextResponse.json(body)
      } catch (codeError) {
        console.error('[creator claim] code error', codeError)
        await release('code')
        return NextResponse.json({ error: 'Impossible de générer le code.' }, { status: 502 })
      }
    }

    try {
      await sendCreatorClaimTeamEmail({ ambassador: identity, reward: claim.reward, promoCode: null })
    } catch (emailError) {
      console.error('[creator claim] email error', emailError)
      await release('email')
      return NextResponse.json({ error: 'Impossible d’envoyer le mail de réclamation.' }, { status: 502 })
    }

    const body: CreatorClaimResponse = { reward: claim.reward, promoCode: null }
    return NextResponse.json(body)
  } catch (error) {
    console.error('[creator claim] unexpected error', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
