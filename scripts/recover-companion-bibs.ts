/**
 * Recovery of the OPEN companion bibs lost on 2026-12-01: the trigger enforce_single_promocode_per_order
 * rejected the companion row of a RANKED registration (fixed by migration 20261201120000), so the RANKED
 * registration exists and the paid OPEN bib does not. The SAS and the price come from the Stripe
 * PaymentIntent metadata (`companion_waves`, `companion_prices`), listed in the config file.
 *
 * Same steps as /api/registrations/create for a companion: a registration linked to the RANKED one
 * (companion_of), no promo code, no transfer link, an OPEN bib, the chosen SAS, and the waiver of the RANKED
 * registration copied (the same person runs both bibs). `created_at` follows the order.
 *
 * Usage (dry run by default, nothing is written):
 *   node --env-file=.env.local --import tsx scripts/recover-companion-bibs.ts scripts/recover-companion-bibs.config.json
 *   ... --apply                 writes
 *   ... --apply --send-emails   also sends the ticket email of each new bib (needs RESEND_API_KEY)
 * Idempotent: a RANKED registration that already has a companion is skipped.
 */
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { sendTicketEmail } from '../src/lib/email'
import { assignBibNumber, getBibRange } from '../src/lib/bibNumber'
import { formatWaveStartTime } from '../src/lib/openSas'
import { resolveQrImageUrl } from '../src/lib/qrcode/upload'

interface CompanionRecovery {
  orderId: string
  /** Stripe metadata `companion_waves`. */
  waveIndex: number
  /** Stripe metadata `companion_prices`, in cents. */
  priceCents: number
}

interface Config {
  eventId: string
  /** The OPEN ticket the companion bib belongs to (operations_config.open_companion.ticket_id of the RANKED ticket). */
  openTicketId: string
  orders: CompanionRecovery[]
}

const args = process.argv.slice(2)
const apply = args.includes('--apply')
const sendEmails = args.includes('--send-emails')
const siteUrlArgIndex = args.indexOf('--site-url')
// The value of --site-url is not the config path; an absent flag (index -1) must exclude nothing.
const configPath = args.find((arg, index) => !arg.startsWith('--') && (siteUrlArgIndex < 0 || index !== siteUrlArgIndex + 1))
if (!configPath) throw new Error('Usage: recover-companion-bibs.ts <config.json> [--apply] [--send-emails]')
if (sendEmails && !apply) throw new Error('--send-emails needs --apply')

const config = JSON.parse(readFileSync(configPath, 'utf8')) as Config
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !serviceKey) throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required')
// Links go to customers: never read NEXT_PUBLIC_SITE_URL here, a local .env.local points it at localhost.
const siteUrlIndex = args.indexOf('--site-url')
const siteUrl = (siteUrlIndex >= 0 ? args[siteUrlIndex + 1] : 'https://www.overbound-race.com').replace(/\/$/, '')
if (!/^https:\/\//.test(siteUrl)) throw new Error(`Refusing to build customer links on ${siteUrl}: pass an https --site-url`)
console.log(`Links point to ${siteUrl}`)

const admin = createClient(url, serviceKey, { auth: { persistSession: false } })
const log = (message: string) => console.log(`${apply ? '[apply]' : '[dry-run]'} ${message}`)

async function main() {
  const { data: event, error: eventError } = await admin
    .from('events')
    .select('title, date, location, capacity, ranked_bib_capacity')
    .eq('id', config.eventId)
    .single()
  if (eventError || !event) throw new Error(`event ${config.eventId}: ${eventError?.message}`)
  const { data: openTicket, error: ticketError } = await admin.from('tickets').select('name, race_id').eq('id', config.openTicketId).single()
  if (ticketError || !openTicket) throw new Error(`ticket ${config.openTicketId}: ${ticketError?.message}`)
  const bibRange = getBibRange(event, 'open')
  if (!bibRange) throw new Error('open bib capacity is not configured for this event')

  for (const order of config.orders) {
    const label = `order ${order.orderId.slice(0, 8)}`
    const { data: main, error } = await admin
      .from('registrations')
      .select('id, user_id, email, sex, is_minor, created_at, race_format, cancelled_at, qr_code_token')
      .eq('order_id', order.orderId)
      .is('companion_of', null)
      .maybeSingle()
    if (error || !main) throw new Error(`${label}: RANKED registration not found (${error?.message ?? 'none'})`)
    if (main.cancelled_at || main.race_format !== 'ranked') {
      log(`${label}: registration cancelled or not RANKED, skipped`)
      continue
    }

    const { count } = await admin.from('registrations').select('id', { count: 'exact', head: true }).eq('companion_of', main.id)
    if ((count ?? 0) > 0) {
      log(`${label}: companion bib already exists, skipped`)
      continue
    }

    log(`${label} ${main.email}: create OPEN companion bib of ${main.id.slice(0, 8)}, SAS ${order.waveIndex}, ${order.priceCents} cents, waiver copied`)
    if (!apply) continue

    const qr = randomUUID()
    const { data: companion, error: insertError } = await admin
      .from('registrations')
      .insert({
        user_id: main.user_id,
        event_id: config.eventId,
        ticket_id: config.openTicketId,
        event_price_tier_id: null,
        order_id: order.orderId,
        email: main.email,
        provider: 'internal',
        provider_registration_id: null,
        stripe_payment_intent_id: (await admin.from('orders').select('provider_order_id').eq('id', order.orderId).single()).data?.provider_order_id ?? null,
        qr_code_token: qr,
        transfer_token: null,
        checked_in: false,
        claim_status: 'pending',
        approval_status: 'approved',
        race_id: openTicket.race_id,
        promotional_code_id: null,
        distance_ideal_km: 1,
        distance_min_km: 1,
        sex: main.sex,
        is_minor: main.is_minor === true,
        flexible_refund: false,
        paid_ticket_cents: order.priceCents,
        companion_of: main.id,
        created_at: main.created_at,
      })
      .select('id')
      .single()
    if (insertError || !companion) throw new Error(`${label}: insert failed: ${insertError?.message}`)

    const bib = await assignBibNumber({ admin, eventId: config.eventId, registrationId: companion.id, raceFormat: 'open', bibRange })
    const { data: wave, error: waveError } = await admin.rpc('assign_selected_wave_to_registration', {
      p_event_id: config.eventId,
      p_registration_id: companion.id,
      p_wave_index: order.waveIndex,
    })
    if (waveError) throw new Error(`${label}: SAS ${order.waveIndex} assignment failed (registration ${companion.id} kept, bib ${bib}): ${waveError.message}`)

    const { data: signatures } = await admin
      .from('registration_signatures')
      .select('regulation_version, signed_at, signature_data, context, signer_user_id, ip_address, user_agent')
      .eq('registration_id', main.id)
    if (!signatures || signatures.length === 0) {
      console.error(`${label}: the RANKED registration has no waiver to copy, the companion bib has none`)
    } else {
      const { error: signatureError } = await admin
        .from('registration_signatures')
        .insert(signatures.map((signature) => ({ ...signature, registration_id: companion.id })))
      if (signatureError) console.error(`${label}: waiver not copied: ${signatureError.message}`)
    }

    console.log(`[apply] ${label}: companion ${companion.id}, bib ${bib}, SAS ${JSON.stringify(wave)}`)

    if (sendEmails) {
      const { data: row } = await admin.from('registrations').select('start_time, wave_index').eq('id', companion.id).single()
      const { data: profile } = await admin.from('profiles').select('first_name, last_name').eq('id', main.user_id).maybeSingle()
      const participantName = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ').trim() || main.email || ''
      const sent = await sendTicketEmail({
        to: main.email ?? '',
        participantName,
        eventTitle: event.title,
        eventDate: new Date(event.date).toLocaleDateString('fr-FR', { dateStyle: 'full', timeZone: 'Europe/Paris' }),
        eventLocation: event.location ?? '',
        ticketName: openTicket.name,
        startTime: formatWaveStartTime(row?.start_time),
        waveIndex: row?.wave_index ?? null,
        bibNumber: bib,
        qrUrl: await resolveQrImageUrl(qr, siteUrl),
        manageUrl: `${siteUrl}/account/tickets?ticket=${companion.id}`,
      })
      if (sent.error) console.error(`${label}: ticket email refused: ${sent.error.message}`)
      else console.log(`[apply] ${label}: ticket email sent to ${main.email}`)
    }
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
