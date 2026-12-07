import { countRecurringRewards } from './program'
import { creatorSubmissionSchema, type CreatorSubmissionInput } from './schemas'
import type {
  CreatorLevel,
  CreatorNextReward,
  CreatorProgramRules,
  CreatorReward,
  CreatorRewardStatus,
  CreatorSubmission,
  CreatorSubmissionKind,
  CreatorSubmissionStatus,
} from './types'

export const SUBMISSION_STATUS_LABELS: Record<CreatorSubmissionStatus, string> = {
  pending: 'En attente',
  approved: 'Validé',
  rejected: 'Refusé',
}

export const SUBMISSION_STATUS_STYLES: Record<CreatorSubmissionStatus, string> = {
  pending: 'border-warning/40 bg-warning/10 text-warning',
  approved: 'border-success/40 bg-success/10 text-success',
  rejected: 'border-destructive/40 bg-destructive/10 text-destructive',
}

export const CREATOR_REWARD_STATUS_LABELS: Record<CreatorRewardStatus, string> = {
  earned: 'Débloquée',
  claimed: 'Réclamée',
  fulfilled: 'Remise',
  cancelled: 'Annulée',
}

export const SUBMISSION_KIND_LABELS: Record<CreatorSubmissionKind, string> = {
  content: 'Contenu',
  relay: 'Relais club ou entreprise',
}

export type CreatorLadderState = 'reached' | 'next' | 'locked'

export interface CreatorLadderStep {
  level: number
  name: string
  description: string
  pointsRequired: number
  kind: CreatorLevel['kind']
  state: CreatorLadderState
  rewardStatus: CreatorRewardStatus | null
  rewardExpired: boolean
}

export interface CreatorRecurringSummary {
  name: string
  intervalPoints: number
  earned: number
  nextAt: number
}

const isExpired = (reward: CreatorReward | undefined, now: Date): boolean =>
  Boolean(reward?.expires_at && reward.status === 'earned' && new Date(reward.expires_at).getTime() < now.getTime())

export const buildCreatorLadder = (
  rules: CreatorProgramRules,
  totalPoints: number,
  rewards: CreatorReward[],
  now: Date = new Date(),
): CreatorLadderStep[] => {
  const nextLevel = rules.levels.find((level) => totalPoints < level.points_required)?.reward_level ?? null
  return rules.levels.map((level) => {
    const reward = rewards.find((item) => item.reward_level === level.reward_level)
    const state: CreatorLadderState =
      totalPoints >= level.points_required ? 'reached' : level.reward_level === nextLevel ? 'next' : 'locked'
    return {
      level: level.reward_level,
      name: level.reward_name,
      description: level.description,
      pointsRequired: level.points_required,
      kind: level.kind,
      state,
      rewardStatus: reward?.status ?? null,
      rewardExpired: isExpired(reward, now),
    }
  })
}

export const buildCreatorRecurring = (rules: CreatorProgramRules, totalPoints: number): CreatorRecurringSummary | null => {
  const { recurring } = rules
  if (!recurring) return null
  const earned = countRecurringRewards(recurring, totalPoints)
  return {
    name: recurring.reward_name,
    intervalPoints: recurring.interval_points,
    earned,
    nextAt: recurring.base_points + (earned + 1) * recurring.interval_points,
  }
}

/** Rewards won and still claimable: earned and not past their expiry date. */
export const getClaimableCreatorRewards = (rewards: CreatorReward[], now: Date = new Date()): CreatorReward[] =>
  rewards
    .filter((reward) => reward.status === 'earned' && !isExpired(reward, now))
    .sort((a, b) => a.reward_level - b.reward_level)

export interface CreatorProgress {
  /** 0 to 100, share of the way between the last threshold reached and the next one. */
  percent: number
  fromPoints: number
  toPoints: number
}

export const getCreatorProgress = (
  rules: CreatorProgramRules,
  totalPoints: number,
  next: CreatorNextReward | null,
): CreatorProgress | null => {
  if (!next) return null
  const reached = rules.levels.filter((level) => totalPoints >= level.points_required)
  const fromPoints = reached.length > 0 ? reached[reached.length - 1].points_required : 0
  const span = next.points_required - fromPoints
  const percent = span > 0 ? Math.min(100, Math.max(0, Math.round(((totalPoints - fromPoints) / span) * 100))) : 0
  return { percent, fromPoints, toPoints: next.points_required }
}

/** Shown to a creator who has exactly one point: the team has seen the first contribution. */
export const getFirstPointMessage = (totalPoints: number, next: CreatorNextReward | null): string | null => {
  if (totalPoints !== 1 || !next) return null
  return `Merci pour ton premier contenu. L’équipe l’a vu. Continue, ton prochain palier est à ${next.points_required} points.`
}

export const formatCreatorPoints = (points: number): string => {
  const abs = Math.abs(points)
  return `${points > 0 ? '+' : points < 0 ? '-' : ''}${abs} point${abs > 1 ? 's' : ''}`
}

export const describeSubmission = (submission: CreatorSubmission): string =>
  submission.kind === 'relay' ? submission.contact_name ?? 'Relais' : submission.url ?? 'Contenu'

export interface SubmissionDraft {
  kind: CreatorSubmissionKind
  url: string
  contactName: string
  note: string
}

export type SubmissionFieldErrors = Partial<Record<'url' | 'contact_name' | 'note', string>>

export type SubmissionValidation =
  | { ok: true; data: CreatorSubmissionInput }
  | { ok: false; errors: SubmissionFieldErrors }

/** Validates the form with the same Zod schema as the API, so both sides agree. */
export const validateSubmissionDraft = (draft: SubmissionDraft): SubmissionValidation => {
  const candidate = {
    kind: draft.kind,
    url: draft.kind === 'content' ? draft.url.trim() || undefined : undefined,
    contact_name: draft.kind === 'relay' ? draft.contactName.trim() || undefined : undefined,
    note: draft.note,
  }
  const parsed = creatorSubmissionSchema.safeParse(candidate)
  if (parsed.success) return { ok: true, data: parsed.data }
  const errors: SubmissionFieldErrors = {}
  for (const issue of parsed.error.issues) {
    const key = issue.path[0]
    if (key === 'url' || key === 'contact_name' || key === 'note') errors[key] ??= issue.message
  }
  return { ok: false, errors }
}
