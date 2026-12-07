import { randomInt } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { REWARD_COLUMNS } from './rewards'
import type { CreatorLevel, CreatorReward } from './types'

type Admin = Pick<SupabaseClient, 'from'>

export type CreatorClaimFailure = 'NOT_FOUND' | 'EXPIRED' | 'NOT_CLAIMABLE'

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const FALLBACK_VALIDITY_DAYS = 365

/** Unguessable single-use code, e.g. CREA-7K4PQ2XM. Ambiguous characters (0, O, 1, I) are left out. */
export const generateCreatorCode = (): string =>
  `CREA-${Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')}`

/** Code lifetime: the level's hours when set, else until the season ends, else one year. */
export const resolveCodeExpiry = (level: Pick<CreatorLevel, 'code_valid_hours'>, now: Date, seasonEndsAt: string | null): Date => {
  if (level.code_valid_hours) return new Date(now.getTime() + level.code_valid_hours * 3_600_000)
  if (seasonEndsAt) return new Date(seasonEndsAt)
  return new Date(now.getTime() + FALLBACK_VALIDITY_DAYS * 86_400_000)
}

/**
 * Moves one reward from earned to claimed. Status and expiry are part of the UPDATE, so two
 * concurrent claims cannot both succeed.
 */
export async function claimCreatorReward(
  admin: Admin,
  params: { ambassadorId: string; programYear: number; rewardLevel: number; now?: Date },
): Promise<{ ok: true; reward: CreatorReward } | { ok: false; reason: CreatorClaimFailure }> {
  const { ambassadorId, programYear, rewardLevel, now = new Date() } = params
  const { data, error } = await admin
    .from('ambassador_creator_rewards')
    .update({ status: 'claimed', claimed_at: now.toISOString() })
    .eq('ambassador_id', ambassadorId)
    .eq('program_year', programYear)
    .eq('reward_level', rewardLevel)
    .eq('status', 'earned')
    .or(`expires_at.is.null,expires_at.gt.${now.toISOString()}`)
    .select(REWARD_COLUMNS)
    .maybeSingle()
  if (error) throw error
  if (data) return { ok: true, reward: data as unknown as CreatorReward }

  const { data: existing, error: lookupError } = await admin
    .from('ambassador_creator_rewards')
    .select('status, expires_at')
    .eq('ambassador_id', ambassadorId)
    .eq('program_year', programYear)
    .eq('reward_level', rewardLevel)
    .maybeSingle()
  if (lookupError) throw lookupError
  if (!existing) return { ok: false, reason: 'NOT_FOUND' }
  if (existing.status === 'earned') return { ok: false, reason: 'EXPIRED' }
  return { ok: false, reason: 'NOT_CLAIMABLE' }
}

/** Puts a claim back to earned (for example when the code or the team email could not be produced). */
export async function releaseCreatorRewardClaim(admin: Admin, rewardId: string): Promise<void> {
  const { error } = await admin
    .from('ambassador_creator_rewards')
    .update({ status: 'earned', claimed_at: null, promo_code_id: null })
    .eq('id', rewardId)
    .eq('status', 'claimed')
    .is('fulfilled_at', null)
  if (error) throw error
}

export interface CreatorPromoCode {
  id: string
  code: string
  expiresAt: string
}

/**
 * Creates the discount code of a claimed reward: single use, unguessable, global to the ladder.
 * It is deliberately NOT linked to `ambassadors` or `ambassador_promotional_codes`, so
 * `isAmbassadorPromoRow` never recognises it: it earns no sales points and does not count as the
 * order's ambassador code. Retries with a fresh code if the generated one already exists.
 */
export async function createCreatorDiscountCode(
  admin: Admin,
  params: { level: Pick<CreatorLevel, 'reward_name' | 'discount_percent' | 'code_valid_hours'>; now: Date; seasonEndsAt: string | null },
): Promise<CreatorPromoCode> {
  const { level, now, seasonEndsAt } = params
  if (!level.discount_percent) throw new Error('[creator claim] discount level without discount_percent')
  const validUntil = resolveCodeExpiry(level, now, seasonEndsAt)

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const code = generateCreatorCode()
    const { data, error } = await admin
      .from('promotional_codes')
      .insert({
        code,
        name: `Créateur : ${level.reward_name}`,
        description: 'Code généré à la réclamation d’une récompense Créateur. Usage unique.',
        discount_percent: level.discount_percent,
        discount_amount: null,
        currency: 'eur',
        valid_from: now.toISOString(),
        valid_until: validUntil.toISOString(),
        usage_limit: 1,
        is_active: true,
        tier_order: null,
        auto_activate: false,
      })
      .select('id, code')
      .single()
    if (!error && data) return { id: String(data.id), code: String(data.code), expiresAt: validUntil.toISOString() }
    if ((error as { code?: string } | null)?.code !== '23505') throw error
  }
  throw new Error('[creator claim] could not generate a unique code')
}

/** Stores the generated code on the reward. Discount rewards are handed over at once, so they are fulfilled. */
export async function attachCodeToReward(
  admin: Admin,
  params: { rewardId: string; promoCodeId: string; now: Date },
): Promise<CreatorReward> {
  const { data, error } = await admin
    .from('ambassador_creator_rewards')
    .update({ promo_code_id: params.promoCodeId, status: 'fulfilled', fulfilled_at: params.now.toISOString() })
    .eq('id', params.rewardId)
    .eq('status', 'claimed')
    .select(REWARD_COLUMNS)
    .single()
  if (error) throw error
  return data as unknown as CreatorReward
}
