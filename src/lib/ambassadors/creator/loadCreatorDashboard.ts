import type { SupabaseClient } from '@supabase/supabase-js'
import type { AmbassadorSeason } from '@/lib/ambassadors/season'
import type { CreatorDashboardResponse } from './apiTypes'
import { loadCreatorRules } from './loadCreatorRules'
import { getCreatorNextReward } from './program'
import { REWARD_COLUMNS } from './rewards'
import { SUBMISSION_COLUMNS } from './submissions'
import type { CreatorPointsEntry, CreatorReward, CreatorSubmission } from './types'

type Admin = Pick<SupabaseClient, 'from'>

const HISTORY_LIMIT = 100

/** Everything the Creator block of the ambassador dashboard shows, for the running season. */
export async function loadCreatorDashboard(admin: Admin, ambassadorId: string, season: AmbassadorSeason): Promise<CreatorDashboardResponse> {
  const programYear = season.season
  const [rules, points, rewards, submissions] = await Promise.all([
    loadCreatorRules(admin, programYear),
    admin
      .from('ambassador_creator_points')
      .select('id, ambassador_id, program_year, points, kind, reason, submission_id, actor_profile_id, idempotency_key, created_at')
      .eq('ambassador_id', ambassadorId)
      .eq('program_year', programYear)
      .order('created_at', { ascending: false })
      .limit(HISTORY_LIMIT),
    admin
      .from('ambassador_creator_rewards')
      .select(REWARD_COLUMNS)
      .eq('ambassador_id', ambassadorId)
      .eq('program_year', programYear)
      .order('reward_level', { ascending: true }),
    admin
      .from('ambassador_creator_submissions')
      .select(SUBMISSION_COLUMNS)
      .eq('ambassador_id', ambassadorId)
      .eq('program_year', programYear)
      .order('created_at', { ascending: false })
      .limit(HISTORY_LIMIT),
  ])
  if (points.error) throw points.error
  if (rewards.error) throw rewards.error
  if (submissions.error) throw submissions.error

  const pointsHistory = (points.data ?? []) as unknown as CreatorPointsEntry[]
  // The history is capped for display, so the total comes from a full sum below only when it was cut.
  let totalPoints = pointsHistory.reduce((sum, entry) => sum + entry.points, 0)
  if (pointsHistory.length >= HISTORY_LIMIT) {
    const { data, error } = await admin
      .from('ambassador_creator_points')
      .select('points')
      .eq('ambassador_id', ambassadorId)
      .eq('program_year', programYear)
    if (error) throw error
    totalPoints = (data ?? []).reduce((sum, row) => sum + Number((row as { points: number }).points), 0)
  }

  return {
    season: programYear,
    totalPoints,
    rules,
    levels: rules.levels,
    nextReward: getCreatorNextReward(rules, totalPoints),
    rewards: (rewards.data ?? []) as unknown as CreatorReward[],
    submissions: (submissions.data ?? []) as unknown as CreatorSubmission[],
    pointsHistory,
  }
}
