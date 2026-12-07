import { creatorBonusSchema, creatorDecisionSchema } from '@/lib/ambassadors/creator/schemas'
import type { CreatorBonusInput, CreatorDecisionInput } from '@/lib/ambassadors/creator/schemas'
import type { CreatorRewardStatus, CreatorSubmissionKind, CreatorSubmissionStatus } from '@/lib/ambassadors/creator/types'

export const SUBMISSION_STATUS_LABELS: Record<CreatorSubmissionStatus, string> = {
  pending: 'À traiter',
  approved: 'Validée',
  rejected: 'Refusée',
}

export const SUBMISSION_STATUS_STYLES: Record<CreatorSubmissionStatus, string> = {
  pending: 'border-warning/40 bg-warning/20 text-warning',
  approved: 'border-success/40 bg-success/20 text-success',
  rejected: 'border-destructive/40 bg-destructive/20 text-destructive',
}

export const SUBMISSION_KIND_LABELS: Record<CreatorSubmissionKind, string> = {
  content: 'Contenu',
  relay: 'Relais club',
}

export const CREATOR_REWARD_STATUS_LABELS: Record<CreatorRewardStatus, string> = {
  earned: 'Débloquée',
  claimed: 'Réclamée',
  fulfilled: 'Remise',
  cancelled: 'Annulée',
}

export const CREATOR_REWARD_STATUS_STYLES: Record<CreatorRewardStatus, string> = {
  earned: 'border-success/40 bg-success/20 text-success',
  claimed: 'border-warning/40 bg-warning/20 text-warning',
  fulfilled: 'border-info/40 bg-info/20 text-info',
  cancelled: 'border-destructive/40 bg-destructive/20 text-destructive',
}

export const CREATOR_STATUS_FILTERS: ReadonlyArray<{ value: CreatorSubmissionStatus; label: string }> = [
  { value: 'pending', label: SUBMISSION_STATUS_LABELS.pending },
  { value: 'approved', label: SUBMISSION_STATUS_LABELS.approved },
  { value: 'rejected', label: SUBMISSION_STATUS_LABELS.rejected },
]

export type DraftResult<T> = { ok: true; value: T } | { ok: false; message: string }

const firstIssue = (error: { issues: ReadonlyArray<{ message: string }> }) => error.issues[0]?.message ?? 'Saisie invalide.'

/** Builds the decision sent to the API; a fresh idempotency key per action, validated by the shared schema. */
export function buildDecision(
  input: { decision: 'approve' | 'reject'; points: number; reason: string },
  newKey: () => string = () => crypto.randomUUID(),
): DraftResult<CreatorDecisionInput> {
  const parsed = creatorDecisionSchema.safeParse({
    decision: input.decision,
    points: input.decision === 'reject' ? 0 : input.points,
    reason: input.reason,
    idempotency_key: newKey(),
  })
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, message: firstIssue(parsed.error) }
}

/** Builds a manual bonus (or removal) of creator points. */
export function buildBonus(
  input: { points: number; reason: string },
  newKey: () => string = () => crypto.randomUUID(),
): DraftResult<CreatorBonusInput> {
  const parsed = creatorBonusSchema.safeParse({ points: input.points, reason: input.reason, idempotency_key: newKey() })
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, message: firstIssue(parsed.error) }
}
