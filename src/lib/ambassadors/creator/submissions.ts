import type { SupabaseClient } from '@supabase/supabase-js'
import { normalizeContentUrl } from './normalizeUrl'
import type { CreatorSubmissionInput } from './schemas'
import type { CreatorSubmission } from './types'

type Admin = Pick<SupabaseClient, 'from'>

export const SUBMISSION_COLUMNS =
  'id, ambassador_id, program_year, kind, url, normalized_url, contact_name, note, status, points_awarded, decision_reason, decided_by, decided_at, created_at'

export type SubmitFailure = 'DUPLICATE' | 'INVALID_URL'

/** Records a content link or a club relay as pending. The same link cannot be sent twice by one ambassador. */
export async function submitCreatorContribution(
  admin: Admin,
  params: { ambassadorId: string; programYear: number; input: CreatorSubmissionInput },
): Promise<{ ok: true; submission: CreatorSubmission } | { ok: false; reason: SubmitFailure }> {
  const { ambassadorId, programYear, input } = params
  const isContent = input.kind === 'content'
  const normalizedUrl = isContent && input.url ? normalizeContentUrl(input.url) : null
  if (isContent && !normalizedUrl) return { ok: false, reason: 'INVALID_URL' }

  const { data, error } = await admin
    .from('ambassador_creator_submissions')
    .insert({
      ambassador_id: ambassadorId,
      program_year: programYear,
      kind: input.kind,
      url: isContent ? (input.url ?? null) : null,
      normalized_url: normalizedUrl,
      contact_name: isContent ? null : (input.contact_name ?? null),
      note: input.note,
    })
    .select(SUBMISSION_COLUMNS)
    .single()
  if (error) {
    if ((error as { code?: string }).code === '23505') return { ok: false, reason: 'DUPLICATE' }
    throw error
  }
  return { ok: true, submission: data as unknown as CreatorSubmission }
}
