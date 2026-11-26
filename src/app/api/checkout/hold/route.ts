import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { supabaseAdmin } from '@/lib/supabase/server'
import { captureException } from '@/lib/sentry'
import { isEventOpenForRegistration } from '@/lib/events/registrationStatus'
import {
  HOLD_MAX_CAPACITY_RATIO,
  HOLD_MAX_SEATS,
  HOLD_MAX_SEATS_PER_IP,
  HOLD_TTL_SECONDS,
  type HoldRefusal,
  type SeatHold,
} from '@/lib/checkout/seatHold'
import { hashClientIp } from '@/lib/checkout/seatHoldServer'

export const runtime = 'nodejs'

const asError = (error: unknown) => (error instanceof Error ? error : new Error(JSON.stringify(error)))

const holdKey = z.string().min(16).max(64)

const reserveSchema = z.object({
  eventId: z.string().uuid(),
  holderKey: holdKey,
  seats: z.number().int().min(1).max(HOLD_MAX_SEATS),
})

const releaseSchema = z.object({ eventId: z.string().uuid(), holderKey: holdKey })

/**
 * Holds the seats of a visitor still filling the checkout. Open to anonymous visitors on purpose
 * (they sign in only at the end), so abuse is bounded in the database: see the migration.
 * A refusal is a normal answer, not an error: the visitor just gets no reservation.
 */
export async function POST(request: NextRequest) {
  const parsed = reserveSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Paramètres invalides.' }, { status: 400 })
  const { eventId, holderKey, seats } = parsed.data

  try {
    const admin = supabaseAdmin()
    const { data: event } = await admin.from('events').select('id, date, sales_start, status').eq('id', eventId).maybeSingle()
    if (!event) return NextResponse.json({ error: 'Événement introuvable.' }, { status: 404 })
    if (!isEventOpenForRegistration(event)) return NextResponse.json<SeatHold>({ held: false, reason: 'EVENT_CLOSED' })

    const { data, error } = await admin.rpc('reserve_checkout_seats', {
      p_event_id: eventId,
      p_holder_key: holderKey,
      p_seats: seats,
      p_ip_hash: hashClientIp(request.headers),
      p_ttl_seconds: HOLD_TTL_SECONDS,
      p_max_hold_ratio: HOLD_MAX_CAPACITY_RATIO,
      p_max_seats_per_ip: HOLD_MAX_SEATS_PER_IP,
    })
    if (error) throw error

    const row = (data as Array<{ out_held: boolean; out_reason: string; out_seats: number; out_expires_at: string | null }> | null)?.[0]
    if (!row?.out_held || !row.out_expires_at) {
      return NextResponse.json<SeatHold>({ held: false, reason: (row?.out_reason ?? 'NO_CAPACITY') as HoldRefusal })
    }
    return NextResponse.json<SeatHold>({ held: true, seats: row.out_seats, expiresAt: row.out_expires_at })
  } catch (error) {
    // The reservation is a courtesy: a failure must never block the purchase itself.
    captureException(asError(error), { route: 'checkout/hold', eventId })
    return NextResponse.json<SeatHold>({ held: false, reason: 'NO_CAPACITY' })
  }
}

/** Gives the seats back (order paid, tickets removed). Idempotent. */
export async function DELETE(request: NextRequest) {
  const parsed = releaseSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Paramètres invalides.' }, { status: 400 })
  try {
    const { error } = await supabaseAdmin().rpc('release_checkout_seats', {
      p_event_id: parsed.data.eventId,
      p_holder_key: parsed.data.holderKey,
    })
    if (error) throw error
    return NextResponse.json({ released: true })
  } catch (error) {
    captureException(asError(error), { route: 'checkout/hold', eventId: parsed.data.eventId })
    return NextResponse.json({ released: false })
  }
}
