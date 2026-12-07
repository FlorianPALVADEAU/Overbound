import type { SupabaseClient } from '@supabase/supabase-js'
import { listCreatorEarnedTargets } from './program'
import type { CreatorProgramRules } from './types'

type Admin = Pick<SupabaseClient, 'from'>

export const REWARD_COLUMNS =
  'id, ambassador_id, program_year, reward_level, reward_name, kind, points_required, status, earned_at, expires_at, claimed_at, fulfilled_at, promo_code_id'

/** Sum of the creator ledger for one ambassador and season. */
export async function loadCreatorTotal(admin: Admin, ambassadorId: string, programYear: number): Promise<number> {
  const { data, error } = await admin
    .from('ambassador_creator_points')
    .select('points')
    .eq('ambassador_id', ambassadorId)
    .eq('program_year', programYear)
  if (error) throw error
  return (data ?? []).reduce((sum, row) => sum + Number((row as { points: number }).points), 0)
}

/**
 * Creates the reward rows the total justifies and that do not exist yet. Idempotent: the unique key
 * (ambassador, season, level) ignores duplicates, so a retry or a concurrent call creates nothing twice.
 * Rewards are never removed here: a negative correction does not take back a reward already earned.
 * Returns the levels created by this call.
 */
export async function reconcileCreatorRewards(
  admin: Admin,
  params: { ambassadorId: string; programYear: number; rules: CreatorProgramRules; seasonEndsAt: string | null; now?: Date },
): Promise<number[]> {
  const { ambassadorId, programYear, rules, seasonEndsAt, now = new Date() } = params
  const total = await loadCreatorTotal(admin, ambassadorId, programYear)
  const targets = listCreatorEarnedTargets(rules, total)
  if (targets.length === 0) return []

  const { data, error } = await admin
    .from('ambassador_creator_rewards')
    .upsert(
      targets.map((target) => ({
        ambassador_id: ambassadorId,
        program_year: programYear,
        reward_level: target.reward_level,
        reward_name: target.reward_name,
        kind: target.kind,
        points_required: target.points_required,
        status: 'earned',
        earned_at: now.toISOString(),
        expires_at: seasonEndsAt,
      })),
      { onConflict: 'ambassador_id,program_year,reward_level', ignoreDuplicates: true },
    )
    .select('reward_level')
  if (error) throw error
  return (data ?? []).map((row) => Number((row as { reward_level: number }).reward_level))
}
