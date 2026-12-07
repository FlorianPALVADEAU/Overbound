import type { SupabaseClient } from '@supabase/supabase-js'
import { buildCreatorRules } from './program'
import type { CreatorLevelRow, CreatorProgramRules, CreatorRuleRow } from './types'

type Admin = Pick<SupabaseClient, 'from'>

/** Ladder and recurring rule of a season, read from the database (never hard coded). */
export async function loadCreatorRules(admin: Admin, programYear: number): Promise<CreatorProgramRules> {
  const [levels, rules] = await Promise.all([
    admin
      .from('ambassador_creator_levels')
      .select('effective_year, reward_level, points_required, reward_name, description, kind, discount_percent, code_valid_hours')
      .lte('effective_year', programYear),
    admin
      .from('ambassador_creator_program_rules')
      .select('effective_year, recurring_base_points, recurring_interval_points, recurring_reward_name')
      .lte('effective_year', programYear),
  ])
  if (levels.error) throw levels.error
  if (rules.error) throw rules.error
  return buildCreatorRules((levels.data ?? []) as CreatorLevelRow[], (rules.data ?? []) as CreatorRuleRow[], programYear)
}
