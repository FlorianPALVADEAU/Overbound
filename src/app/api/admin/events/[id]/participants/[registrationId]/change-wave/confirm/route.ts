import { createHash } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import { requireAdminOrganization } from '@/lib/auth/requireAdminOrganization'
import { supabaseAdmin } from '@/lib/supabase/server'
import { getEventCorrectionCutoff } from '@/lib/admin/eventCorrectionCutoff'

const paramsSchema = z.object({ id: z.string().uuid(), registrationId: z.string().uuid() })

const bodySchema = z.object({
  commandId: z.string().uuid(),
  waveIndex: z.number().int().min(1).max(24),
  reason: z.string().trim().min(1).max(1_000),
  expectedWaveIndex: z.number().int().nullable(),
  expectedStartTime: z.string().datetime({ offset: true }).nullable(),
}).strict()

const errorResponse = (message: string, status: number, code?: string) =>
  NextResponse.json(code ? { error: message, code } : { error: message }, { status })

/**
 * Commande serveur de changement de SAS. La RPC fait mutation + audit dans une
 * seule transaction, idempotente par (organisation, commandId).
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; registrationId: string }> },
) {
  const parsedParams = paramsSchema.safeParse(await params)
  if (!parsedParams.success) return errorResponse('Identifiants événement ou inscription invalides', 400)

  const body: unknown = await request.json().catch(() => null)
  const parsedBody = bodySchema.safeParse(body)
  if (!parsedBody.success) return errorResponse('Commande de confirmation invalide', 400)

  const auth = await requireAdminOrganization(request)
  if (!auth.ok) return auth.response

  const { id: eventId, registrationId } = parsedParams.data
  const command = parsedBody.data
  const admin = supabaseAdmin()

  const { data: event, error: eventError } = await admin
    .from('events')
    .select('date')
    .eq('id', eventId)
    .eq('organization_id', auth.organizationId)
    .maybeSingle()
  if (eventError) {
    console.error('[admin wave confirm] event lookup failed', eventError)
    return errorResponse('Impossible de vérifier l’événement', 500)
  }
  if (!event) return errorResponse('Événement introuvable', 404)

  const cutoff = getEventCorrectionCutoff({ eventStart: event.date })
  if (!cutoff.allowed) {
    return errorResponse(cutoff.blocker ?? 'Correction bloquée à partir de J-1.', 422)
  }

  const requestHash = createHash('sha256')
    .update(JSON.stringify([
      registrationId, command.waveIndex, command.expectedWaveIndex, command.expectedStartTime, command.reason,
    ]))
    .digest('hex')

  const { data, error } = await admin.rpc('admin_confirm_wave_change', {
    p_organization_id: auth.organizationId,
    p_event_id: eventId,
    p_registration_id: registrationId,
    p_target_wave_index: command.waveIndex,
    p_command_id: command.commandId,
    p_preview_id: `wave:${registrationId}:${command.waveIndex}`,
    p_reason: command.reason,
    p_actor_id: auth.user.id,
    p_expected_wave_index: command.expectedWaveIndex,
    p_expected_start_time: command.expectedStartTime,
    p_request_hash: requestHash,
  })

  if (error) {
    console.error('[admin wave confirm] command failed', error)
    const status = error.code === '40001' || error.code === '23505' ? 409
      : error.code === '22023' || error.code === 'P0002' ? 422
        : 500
    return errorResponse(status === 500 ? 'La confirmation a échoué.' : error.message, status, error.code)
  }
  return NextResponse.json({ result: data }, { status: 200 })
}
