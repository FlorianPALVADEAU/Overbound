export type CreatorSubmissionKind = 'content' | 'relay'
export type CreatorSubmissionStatus = 'pending' | 'approved' | 'rejected'
export type CreatorRewardKind = 'merch' | 'discount_code' | 'bib'
export type CreatorRewardStatus = 'earned' | 'claimed' | 'fulfilled' | 'cancelled'
export type CreatorPointsKind = 'submission' | 'bonus'

export interface CreatorLevel {
  reward_level: number
  points_required: number
  reward_name: string
  description: string
  kind: CreatorRewardKind
  discount_percent: number | null
  code_valid_hours: number | null
}

export interface CreatorLevelRow extends CreatorLevel {
  effective_year: number
}

export interface CreatorRecurringRule {
  base_points: number
  interval_points: number
  reward_name: string
}

export interface CreatorRuleRow {
  effective_year: number
  recurring_base_points: number
  recurring_interval_points: number
  recurring_reward_name: string
}

export interface CreatorProgramRules {
  levels: CreatorLevel[]
  recurring: CreatorRecurringRule | null
}

export interface CreatorNextReward {
  reward_level: number
  reward_name: string
  points_required: number
  points_remaining: number
  recurring: boolean
}

export interface CreatorSubmission {
  id: string
  ambassador_id: string
  program_year: number
  kind: CreatorSubmissionKind
  url: string | null
  normalized_url: string | null
  contact_name: string | null
  note: string
  status: CreatorSubmissionStatus
  points_awarded: number
  decision_reason: string | null
  decided_by: string | null
  decided_at: string | null
  created_at: string
}

export interface CreatorPointsEntry {
  id: string
  ambassador_id: string
  program_year: number
  points: number
  kind: CreatorPointsKind
  reason: string
  submission_id: string | null
  actor_profile_id: string
  idempotency_key: string
  created_at: string
}

export interface CreatorReward {
  id: string
  ambassador_id: string
  program_year: number
  reward_level: number
  reward_name: string
  kind: CreatorRewardKind
  points_required: number
  status: CreatorRewardStatus
  earned_at: string
  expires_at: string | null
  claimed_at: string | null
  fulfilled_at: string | null
  promo_code_id: string | null
}

/** A reward the ambassador has reached by points, whether or not a row exists yet. */
export interface CreatorEarnedTarget {
  reward_level: number
  reward_name: string
  kind: CreatorRewardKind
  points_required: number
  discount_percent: number | null
  code_valid_hours: number | null
  recurring: boolean
}
