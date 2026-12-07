import type { SupabaseClient } from '@supabase/supabase-js'
import type { CreatorBonusInput, CreatorDecisionInput } from './schemas'
import { SUBMISSION_COLUMNS } from './submissions'
import type { CreatorSubmission } from './types'

type Admin = Pick<SupabaseClient, 'from'>

const isUniqueViolation = (error: unknown) => (error as { code?: string } | null)?.code === '23505'

export type DecideFailure = 'NOT_FOUND' | 'ALREADY_DECIDED'

/**
 * Approves or rejects a pending submission. The status guard is part of the UPDATE, so two admins
 * cannot decide the same submission. On approval the points go to the ledger; if that insert fails
 * the submission is put back to pending so the team can retry, never left approved without points.
 * Replaying the same idempotency key on an already approved submission is a no-op success.
 */
export async function decideCreatorSubmission(
  admin: Admin,
  params: { submissionId: string; actorProfileId: string; input: CreatorDecisionInput; now?: Date },
): Promise<{ ok: true; submission: CreatorSubmission; replayed: boolean } | { ok: false; reason: DecideFailure }> {
  const { submissionId, actorProfileId, input, now = new Date() } = params
  const approved = input.decision === 'approve'

  const { data: decided, error } = await admin
    .from('ambassador_creator_submissions')
    .update({
      status: approved ? 'approved' : 'rejected',
      points_awarded: approved ? input.points : 0,
      decision_reason: input.reason,
      decided_by: actorProfileId,
      decided_at: now.toISOString(),
    })
    .eq('id', submissionId)
    .eq('status', 'pending')
    .select(SUBMISSION_COLUMNS)
    .maybeSingle()
  if (error) throw error

  if (!decided) {
    const { data: existing, error: lookupError } = await admin
      .from('ambassador_creator_submissions')
      .select(SUBMISSION_COLUMNS)
      .eq('id', submissionId)
      .maybeSingle()
    if (lookupError) throw lookupError
    if (!existing) return { ok: false, reason: 'NOT_FOUND' }
    // Same click sent twice: the ledger row of this key already exists, so nothing more to do.
    const { data: ledger, error: ledgerLookupError } = await admin
      .from('ambassador_creator_points')
      .select('id')
      .eq('idempotency_key', input.idempotency_key)
      .maybeSingle()
    if (ledgerLookupError) throw ledgerLookupError
    if (ledger) return { ok: true, submission: existing as unknown as CreatorSubmission, replayed: true }
    return { ok: false, reason: 'ALREADY_DECIDED' }
  }

  const submission = decided as unknown as CreatorSubmission
  if (!approved) return { ok: true, submission, replayed: false }

  const { error: ledgerError } = await admin.from('ambassador_creator_points').insert({
    ambassador_id: submission.ambassador_id,
    program_year: submission.program_year,
    points: input.points,
    kind: 'submission',
    reason: input.reason,
    submission_id: submission.id,
    actor_profile_id: actorProfileId,
    idempotency_key: input.idempotency_key,
  })
  if (ledgerError) {
    const { error: revertError } = await admin
      .from('ambassador_creator_submissions')
      .update({ status: 'pending', points_awarded: 0, decision_reason: null, decided_by: null, decided_at: null })
      .eq('id', submission.id)
      .eq('status', 'approved')
    if (revertError) console.error('[creator decision] revert error', revertError)
    if (isUniqueViolation(ledgerError)) return { ok: false, reason: 'ALREADY_DECIDED' }
    throw ledgerError
  }
  return { ok: true, submission, replayed: false }
}

/** Manual creator points (positive bonus or negative correction), always with a reason. Idempotent by key. */
export async function grantCreatorBonus(
  admin: Admin,
  params: { ambassadorId: string; programYear: number; actorProfileId: string; input: CreatorBonusInput },
): Promise<{ replayed: boolean }> {
  const { ambassadorId, programYear, actorProfileId, input } = params
  const { error } = await admin.from('ambassador_creator_points').insert({
    ambassador_id: ambassadorId,
    program_year: programYear,
    points: input.points,
    kind: 'bonus',
    reason: input.reason,
    submission_id: null,
    actor_profile_id: actorProfileId,
    idempotency_key: input.idempotency_key,
  })
  if (error) {
    if (isUniqueViolation(error)) return { replayed: true }
    throw error
  }
  return { replayed: false }
}
