/**
 * Recovery of paid orders that ended with no registration (2026-12-01, ticket sales opening).
 *
 * Cause: ambassador_reconcile_rewards hit legacy unique indexes on ambassador_rewards, the trigger on
 * registrations rolled the insert back after Stripe had charged (migration
 * 20261201070000_drop_legacy_ambassador_reward_indexes.sql). The checkout data (SAS choice, waiver
 * signature, emergency contact, T-shirt size) only ever lived in the browser request, so it is gone:
 * the registration is rebuilt from the account profile and the Stripe PaymentIntent metadata.
 *
 * What it does for each listed order (same steps as /api/registrations/create, for one OPEN ticket):
 *   1. inserts the registration, `created_at` forced to the order time (the T-shirt offer follows creation order),
 *   2. assigns the bib (assign_bib_number) and the first available SAS of the ticket,
 *   3. counts the promo code usage. Ambassador points come from the trigger on registrations.
 * No waiver signature is written and no email is sent.
 *
 * Usage (dry run by default, nothing is written):
 *   node --env-file=.env.local --import tsx scripts/recover-orphan-orders.ts scripts/recover-orphan-orders.config.json
 *   ... --apply     writes. Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY of the target project.
 * Idempotent: an order that already has a registration is skipped.
 */
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { assignBibNumber, getBibRange } from '../src/lib/bibNumber'

interface OrderRecovery {
  orderId: string
  /** Stripe metadata `promo_codes`. */
  promoCode: string | null
  /** Stripe metadata `ticket_prices`, in cents. */
  paidTicketCents: number
  /** Only when the profile has none (decision of the organizer). */
  sexOverride?: 'homme' | 'femme'
}

interface RecoveryConfig {
  eventId: string
  /** Ticket bought, an OPEN ticket with SAS selection. */
  ticketId: string
  orders: OrderRecovery[]
}

const apply = process.argv.includes('--apply')
const configPath = process.argv.find((arg, index) => index > 1 && !arg.startsWith('--'))
if (!configPath) throw new Error('Usage: recover-orphan-orders.ts <config.json> [--apply]')

const config = JSON.parse(readFileSync(configPath, 'utf8')) as RecoveryConfig
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !serviceKey) throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required')

const admin = createClient(url, serviceKey, { auth: { persistSession: false } })
const log = (message: string) => console.log(`${apply ? '[apply]' : '[dry-run]'} ${message}`)

async function recoverOrder(order: OrderRecovery, event: { capacity: number | null; ranked_bib_capacity: number | null }, ticket: { race_id: string | null }) {
  const { data: orderRow, error: orderError } = await admin
    .from('orders')
    .select('id, email, status, user_id, created_at, provider_order_id')
    .eq('id', order.orderId)
    .maybeSingle()
  if (orderError || !orderRow) throw new Error(`order ${order.orderId}: ${orderError?.message ?? 'not found'}`)
  if (orderRow.status !== 'paid') {
    log(`order ${order.orderId.slice(0, 8)}: status ${orderRow.status}, skipped`)
    return
  }

  const { count } = await admin.from('registrations').select('id', { count: 'exact', head: true }).eq('order_id', order.orderId)
  if ((count ?? 0) > 0) {
    log(`order ${order.orderId.slice(0, 8)}: already has a registration, skipped`)
    return
  }

  const { data: profile } = await admin.from('profiles').select('sex').eq('id', orderRow.user_id).maybeSingle()
  const sex = profile?.sex ?? order.sexOverride ?? null
  if (!sex) throw new Error(`order ${order.orderId.slice(0, 8)}: no sex on the profile and no sexOverride`)

  let promoId: string | null = null
  if (order.promoCode) {
    const { data: promo } = await admin.from('promotional_codes').select('id').eq('code', order.promoCode).maybeSingle()
    if (!promo) throw new Error(`order ${order.orderId.slice(0, 8)}: promo code ${order.promoCode} not found`)
    promoId = promo.id
  }

  const bibRange = getBibRange(event, 'open')
  if (!bibRange) throw new Error('open bib capacity is not configured for this event')

  log(
    `order ${order.orderId.slice(0, 8)} ${orderRow.email}: create OPEN registration (created_at ${orderRow.created_at}, ` +
      `paid ${order.paidTicketCents} cents, promo ${order.promoCode ?? 'none'}, sex ${sex}), bib, first available SAS`,
  )
  if (!apply) return

  const { data: registration, error: insertError } = await admin
    .from('registrations')
    .insert({
      user_id: orderRow.user_id,
      event_id: config.eventId,
      ticket_id: config.ticketId,
      event_price_tier_id: null,
      order_id: order.orderId,
      email: orderRow.email,
      provider: 'internal',
      provider_registration_id: null,
      stripe_payment_intent_id: orderRow.provider_order_id,
      qr_code_token: randomUUID(),
      transfer_token: randomUUID(),
      checked_in: false,
      claim_status: 'pending',
      approval_status: 'approved',
      race_id: ticket.race_id,
      promotional_code_id: promoId,
      distance_ideal_km: 1,
      distance_min_km: 1,
      flexible_refund: false,
      is_minor: false,
      sex,
      paid_ticket_cents: order.paidTicketCents,
      created_at: orderRow.created_at,
    })
    .select('id')
    .single()
  if (insertError || !registration) throw new Error(`order ${order.orderId.slice(0, 8)}: insert failed: ${insertError?.message}`)

  const bib = await assignBibNumber({ admin, eventId: config.eventId, registrationId: registration.id, raceFormat: 'open', bibRange })
  const { data: wave, error: waveError } = await admin.rpc('assign_first_available_ticket_wave', {
    p_event_id: config.eventId,
    p_registration_id: registration.id,
  })
  if (waveError) throw new Error(`order ${order.orderId.slice(0, 8)}: SAS assignment failed: ${waveError.message}`)

  if (promoId) {
    const { error } = await admin.rpc('increment_promo_code_usage', { promo_code_id: promoId })
    if (error) console.error(`order ${order.orderId.slice(0, 8)}: promo usage not counted: ${error.message}`)
  }

  console.log(`[apply] order ${order.orderId.slice(0, 8)}: registration ${registration.id}, bib ${bib}, SAS ${JSON.stringify(wave)}`)
}

async function main() {
  const { data: event, error } = await admin.from('events').select('capacity, ranked_bib_capacity').eq('id', config.eventId).single()
  if (error || !event) throw new Error(`event ${config.eventId}: ${error?.message}`)
  const { data: ticket, error: ticketError } = await admin.from('tickets').select('race_id').eq('id', config.ticketId).single()
  if (ticketError || !ticket) throw new Error(`ticket ${config.ticketId}: ${ticketError?.message}`)

  for (const order of config.orders) {
    await recoverOrder(order, event, ticket)
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
