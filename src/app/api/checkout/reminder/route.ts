import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/server'
import { captureException } from '@/lib/sentry'
import { isEventOpenForRegistration } from '@/lib/events/registrationStatus'
import { REMINDER_CONSENT_TEXT, reminderRequestSchema, reminderSendAfter } from '@/lib/checkout/reminder'

export const runtime = 'nodejs'

const asError = (error: unknown) => (error instanceof Error ? error : new Error(JSON.stringify(error)))

/**
 * Records a visitor's request for one reminder email. Open to anonymous visitors, so the answer
 * never says whether the address was already known: a second request is silently ignored by the
 * (email, event) unique key, which also caps the mail anyone can trigger to one per address.
 */
export async function POST(request: NextRequest) {
  const parsed = reminderRequestSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Adresse email invalide.' }, { status: 400 })
  const { eventId, ticketId, email } = parsed.data

  try {
    const admin = supabaseAdmin()
    const { data: event } = await admin.from('events').select('id, date, sales_start, status').eq('id', eventId).maybeSingle()
    if (!event) return NextResponse.json({ error: 'Événement introuvable.' }, { status: 404 })
    if (!isEventOpenForRegistration(event)) return NextResponse.json({ error: 'Les inscriptions sont fermées.' }, { status: 409 })

    const { error } = await admin.from('checkout_reminders').upsert(
      {
        email,
        event_id: eventId,
        ticket_id: ticketId ?? null,
        consent_text: REMINDER_CONSENT_TEXT,
        send_after: reminderSendAfter(new Date()).toISOString(),
      },
      { onConflict: 'email,event_id', ignoreDuplicates: true },
    )
    if (error) throw error
    return NextResponse.json({ ok: true })
  } catch (error) {
    captureException(asError(error), { route: 'checkout/reminder', eventId })
    return NextResponse.json({ error: 'Impossible d’enregistrer ta demande pour le moment.' }, { status: 500 })
  }
}
