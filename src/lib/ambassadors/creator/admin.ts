import type { SupabaseClient } from '@supabase/supabase-js'
import type { CreatorAdminRewardRow, CreatorAdminSubmissionRow } from './apiTypes'
import type { CreatorReward, CreatorSubmission, CreatorSubmissionStatus } from './types'
import { SUBMISSION_COLUMNS } from './submissions'
import { REWARD_COLUMNS } from './rewards'

type Admin = Pick<SupabaseClient, 'from'>

type AmbassadorProfile = { first_name?: string | null; last_name?: string | null; email?: string | null }
type AmbassadorJoin = { id: string; profile: AmbassadorProfile | AmbassadorProfile[] | null }

const one = <T>(value: T | T[] | null | undefined): T | null => (Array.isArray(value) ? (value[0] ?? null) : (value ?? null))

export type AmbassadorIdentity = { ambassadorName: string; ambassadorEmail: string; firstName: string | null }

/** Name and email of each ambassador. The display name falls back to the email, then the id. */
export async function loadAmbassadorIdentities(admin: Admin, ambassadorIds: string[]): Promise<Map<string, AmbassadorIdentity>> {
  const ids = [...new Set(ambassadorIds)]
  if (ids.length === 0) return new Map()
  const { data, error } = await admin
    .from('ambassadors')
    .select('id, profile:profiles(first_name, last_name, email)')
    .in('id', ids)
  if (error) throw error
  const byId = new Map((data as unknown as AmbassadorJoin[] | null ?? []).map((row) => [row.id, one(row.profile)]))
  return new Map(
    ids.map((id) => {
      const profile = byId.get(id) ?? null
      const name = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ').trim()
      return [id, { ambassadorName: name || profile?.email || id, ambassadorEmail: profile?.email ?? '', firstName: profile?.first_name ?? null }]
    }),
  )
}

const listIdentity = (identity: AmbassadorIdentity | undefined) => ({
  ambassadorName: identity?.ambassadorName ?? '',
  ambassadorEmail: identity?.ambassadorEmail ?? '',
})

/** Submissions of a status, oldest first (the team works the queue in order), with who sent them. */
export async function listCreatorSubmissions(
  admin: Admin,
  params: { status: CreatorSubmissionStatus; limit?: number },
): Promise<CreatorAdminSubmissionRow[]> {
  const { data, error } = await admin
    .from('ambassador_creator_submissions')
    .select(SUBMISSION_COLUMNS)
    .eq('status', params.status)
    .order('created_at', { ascending: true })
    .limit(params.limit ?? 200)
  if (error) throw error
  const submissions = (data ?? []) as unknown as CreatorSubmission[]
  if (submissions.length === 0) return []

  const identities = await loadAmbassadorIdentities(admin, submissions.map((s) => s.ambassador_id))
  return submissions.map((submission) => ({ ...submission, ...listIdentity(identities.get(submission.ambassador_id)) }))
}

/** Rewards claimed by ambassadors and not yet handed over, oldest claim first, with who claimed them. */
export async function listCreatorRewardsToHandOver(admin: Admin, params: { limit?: number } = {}): Promise<CreatorAdminRewardRow[]> {
  const { data, error } = await admin
    .from('ambassador_creator_rewards')
    .select(REWARD_COLUMNS)
    .eq('status', 'claimed')
    .order('claimed_at', { ascending: true })
    .limit(params.limit ?? 200)
  if (error) throw error
  const rewards = (data ?? []) as unknown as CreatorReward[]
  if (rewards.length === 0) return []

  const identities = await loadAmbassadorIdentities(admin, rewards.map((r) => r.ambassador_id))
  return rewards.map((reward) => ({ ...reward, ...listIdentity(identities.get(reward.ambassador_id)) }))
}

export type FulfilFailure = 'NOT_FOUND' | 'NOT_CLAIMED'

/** The team hands the reward over: claimed -> fulfilled. Anything else is refused. */
export async function fulfilCreatorReward(
  admin: Admin,
  params: { rewardId: string; now?: Date },
): Promise<{ ok: true; reward: CreatorReward } | { ok: false; reason: FulfilFailure }> {
  const now = (params.now ?? new Date()).toISOString()
  const { data, error } = await admin
    .from('ambassador_creator_rewards')
    .update({ status: 'fulfilled', fulfilled_at: now })
    .eq('id', params.rewardId)
    .eq('status', 'claimed')
    .select(REWARD_COLUMNS)
    .maybeSingle()
  if (error) throw error
  if (data) return { ok: true, reward: data as unknown as CreatorReward }

  const { data: existing, error: lookupError } = await admin
    .from('ambassador_creator_rewards')
    .select('id')
    .eq('id', params.rewardId)
    .maybeSingle()
  if (lookupError) throw lookupError
  return { ok: false, reason: existing ? 'NOT_CLAIMED' : 'NOT_FOUND' }
}
