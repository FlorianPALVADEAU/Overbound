/**
 * Sends the "finalise ton inscription" email to the holders whose registration was rebuilt by
 * recover-orphan-orders.ts (same config file). One email per order that still needs completion.
 *
 * Usage (dry run by default, nothing is sent):
 *   node --env-file=.env.local --import tsx scripts/send-complete-registration-emails.ts scripts/recover-orphan-orders.config.json
 *   ... --to you@example.com   sends every email to that address instead (preview, the link still points to the real registration)
 *   ... --correction           marks the email as a correction of a previous one whose link was wrong
 *   ... --send                 sends to the holders. Needs RESEND_API_KEY, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
 * A holder who already completed (a purchase waiver exists) is skipped, so the script can be run again.
 */
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { sendCompleteRegistrationEmail } from '../src/lib/email'
import { needsCompletion } from '../src/lib/registrations/completion'

interface Config {
  orders: Array<{ orderId: string }>
}

const args = process.argv.slice(2)
const send = args.includes('--send')
const toIndex = args.indexOf('--to')
const previewTo = toIndex >= 0 ? args[toIndex + 1] : null
const siteUrlArgIndex = args.indexOf('--site-url')
const correction = args.includes('--correction')
// Values of --to and --site-url are not the config path; an absent flag (index -1) must exclude nothing.
const flagValueIndexes = new Set([toIndex, siteUrlArgIndex].filter((index) => index >= 0).map((index) => index + 1))
const configPath = args.find((arg, index) => !arg.startsWith('--') && !flagValueIndexes.has(index))
if (!configPath) throw new Error('Usage: send-complete-registration-emails.ts <config.json> [--to address | --send]')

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
const mode = send ? '[send]' : previewTo ? `[preview to ${previewTo}]` : '[dry-run]'

const first = <T,>(value: T | T[] | null | undefined): T | null => (Array.isArray(value) ? (value[0] ?? null) : (value ?? null))

async function main() {
  for (const { orderId } of config.orders) {
    const { data: registration, error } = await admin
      .from('registrations')
      .select('id, user_id, email, bib_number, start_time, cancelled_at, ticket:tickets(name), event:events(title, date)')
      .eq('order_id', orderId)
      .is('companion_of', null)
      .maybeSingle()
    if (error || !registration) {
      console.log(`${mode} order ${orderId.slice(0, 8)}: no registration (${error?.message ?? 'not found'}), skipped`)
      continue
    }
    if (registration.cancelled_at) {
      console.log(`${mode} order ${orderId.slice(0, 8)}: registration cancelled, skipped`)
      continue
    }

    const { data: signatures } = await admin.from('registration_signatures').select('context').eq('registration_id', registration.id)
    if (!needsCompletion((signatures ?? []).map((row) => row.context))) {
      console.log(`${mode} order ${orderId.slice(0, 8)}: already completed, skipped`)
      continue
    }

    const { data: profile } = await admin.from('profiles').select('first_name').eq('id', registration.user_id).maybeSingle()
    const event = first(registration.event as { title: string | null; date: string | null } | Array<{ title: string | null; date: string | null }> | null)
    const ticket = first(registration.ticket as { name: string | null } | Array<{ name: string | null }> | null)
    const recipient = previewTo ?? registration.email
    if (!recipient) {
      console.log(`${mode} order ${orderId.slice(0, 8)}: no email, skipped`)
      continue
    }

    const message = {
      to: recipient,
      firstName: profile?.first_name ?? null,
      eventTitle: event?.title ?? 'Overbound',
      eventDateLabel: event?.date
        ? new Date(event.date).toLocaleDateString('fr-FR', { dateStyle: 'full', timeZone: 'Europe/Paris' })
        : '',
      ticketName: ticket?.name ?? null,
      bibNumber: registration.bib_number ?? null,
      departureLabel: registration.start_time
        ? new Date(registration.start_time).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).replace(':', 'h')
        : null,
      completeUrl: `${siteUrl}/account/registration/${registration.id}/complete`,
      isCorrection: correction,
    }

    console.log(`${mode} order ${orderId.slice(0, 8)} -> ${recipient}: bib ${message.bibNumber}, departure ${message.departureLabel}, ${message.completeUrl}`)
    if (!send && !previewTo) continue

    const result = await sendCompleteRegistrationEmail(message)
    if (result.error) throw new Error(`order ${orderId.slice(0, 8)}: Resend refused the email: ${result.error.message}`)
    console.log(`${mode} order ${orderId.slice(0, 8)}: sent (${result.data?.id})`)
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
