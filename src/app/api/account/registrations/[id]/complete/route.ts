import { NextResponse, type NextRequest } from 'next/server'
import { createSupabaseServer, supabaseAdmin } from '@/lib/supabase/server'
import { sendTicketEmail } from '@/lib/email'
import { formatWaveStartTime } from '@/lib/openSas'
import { resolveQrImageUrl } from '@/lib/qrcode/upload'
import { captureException } from '@/lib/sentry'
import { fingerprintWaiver } from '@/lib/legal/waiverDocument'
import { earnsPatch } from '@/lib/patchOffer'
import { parseTshirtQuota, TSHIRT_SIZES } from '@/lib/tshirtOffer'
import {
  buildCompletionSignatureRecord,
  completionSubmissionSchema,
  isCompletionAdult,
  needsCompletion,
} from '@/lib/registrations/completion'

export const runtime = 'nodejs'

type Relation<T> = T | T[] | null

const firstRelation = <T,>(value: Relation<T> | undefined): T | null => {
  if (!value) return null
  return Array.isArray(value) ? (value[0] ?? null) : value
}

interface RegistrationRow {
  id: string
  user_id: string | null
  event_id: string
  email: string | null
  created_at: string
  companion_of: string | null
  cancelled_at: string | null
  tshirt_size: string | null
  start_time: string | null
  wave_index: number | null
  bib_number: number | null
  qr_code_token: string | null
  ticket: Relation<{ name: string | null }>
  event: Relation<{ title: string | null; date: string | null; location: string | null; tshirt_offer_quota: number | null }>
}

const REGISTRATION_SELECT = `
  id, user_id, event_id, email, created_at, companion_of, cancelled_at, tshirt_size, start_time, wave_index, bib_number, qr_code_token,
  ticket:tickets(name),
  event:events(title, date, location, tshirt_offer_quota)
`

/** The registration of the signed-in holder that still lacks its waiver, or the reason it cannot be completed. */
async function loadCompletable(registrationId: string, userId: string) {
  const admin = supabaseAdmin()
  const { data, error } = await admin.from('registrations').select(REGISTRATION_SELECT).eq('id', registrationId).maybeSingle()
  if (error) {
    console.error('[complete registration] lookup error', error)
    return { error: NextResponse.json({ error: 'Erreur serveur.' }, { status: 500 }) }
  }
  const registration = data as RegistrationRow | null
  if (!registration || registration.user_id !== userId || registration.cancelled_at) {
    return { error: NextResponse.json({ error: 'Inscription introuvable.' }, { status: 404 }) }
  }

  const { data: signatures, error: signaturesError } = await admin
    .from('registration_signatures')
    .select('context')
    .eq('registration_id', registration.id)
  if (signaturesError) {
    console.error('[complete registration] signatures lookup error', signaturesError)
    return { error: NextResponse.json({ error: 'Erreur serveur.' }, { status: 500 }) }
  }
  if (!needsCompletion((signatures ?? []).map((row) => (row as { context: string | null }).context))) {
    return { error: NextResponse.json({ error: 'Cette inscription est déjà finalisée.' }, { status: 409 }) }
  }

  return { registration, admin }
}

/** Whether this registration is within the "T-shirt offered to the first N" offer (creation order, companions excluded). */
async function isTshirtOffered(admin: ReturnType<typeof supabaseAdmin>, registration: RegistrationRow, quota: number | null) {
  if (quota === null) return false
  const { count, error } = await admin
    .from('registrations')
    .select('id', { count: 'exact', head: true })
    .eq('event_id', registration.event_id)
    .is('cancelled_at', null)
    .is('companion_of', null)
    .lte('created_at', registration.created_at)
  if (error) {
    console.error('[complete registration] T-shirt rank error', error)
    return false
  }
  return (count ?? 0) <= quota
}

/**
 * The ticket goes out once the registration is complete, like at checkout. A failed send never undoes the
 * signature: the ticket stays available from the account.
 */
async function sendTicket(
  registration: RegistrationRow,
  participant: { firstName: string; lastName: string },
  origin: string,
) {
  if (!registration.email || !registration.qr_code_token) return
  const event = firstRelation(registration.event)
  const ticket = firstRelation(registration.ticket)
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? origin
  try {
    const sent = await sendTicketEmail({
      to: registration.email,
      participantName: `${participant.firstName} ${participant.lastName}`.trim(),
      eventTitle: event?.title ?? 'Overbound',
      eventDate: event?.date
        ? new Date(event.date).toLocaleDateString('fr-FR', { dateStyle: 'full', timeZone: 'Europe/Paris' })
        : '',
      eventLocation: event?.location ?? '',
      ticketName: ticket?.name ?? '',
      startTime: formatWaveStartTime(registration.start_time),
      waveIndex: registration.wave_index,
      bibNumber: registration.bib_number,
      qrUrl: await resolveQrImageUrl(registration.qr_code_token, siteUrl),
      manageUrl: `${siteUrl.replace(/\/$/, '')}/account/tickets?ticket=${registration.id}`,
      patchOffered: earnsPatch(registration),
    })
    if (sent.error) throw new Error(sent.error.message)
  } catch (error) {
    console.error('[complete registration] ticket email failed', error)
    captureException(error as Error, { context: 'complete_registration_ticket_email', registrationId: registration.id })
  }
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const supabase = await createSupabaseServer()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 })

    const { id } = await params
    const loaded = await loadCompletable(id, user.id)
    if (loaded.error) return loaded.error
    const { registration, admin } = loaded

    const event = firstRelation(registration.event)
    const ticket = firstRelation(registration.ticket)
    const { data: profile } = await admin
      .from('profiles')
      .select('first_name, last_name, date_of_birth')
      .eq('id', user.id)
      .maybeSingle()

    const askTshirtSize =
      !registration.tshirt_size && (await isTshirtOffered(admin, registration, parseTshirtQuota(event?.tshirt_offer_quota)))

    return NextResponse.json({
      registration: {
        id: registration.id,
        bibNumber: registration.bib_number,
        startTime: registration.start_time,
        event: { title: event?.title ?? null, date: event?.date ?? null, location: event?.location ?? null },
        ticketName: ticket?.name ?? null,
      },
      defaults: {
        firstName: profile?.first_name ?? '',
        lastName: profile?.last_name ?? '',
        birthDate: profile?.date_of_birth ?? '',
      },
      askTshirtSize,
      tshirtSizes: TSHIRT_SIZES,
    })
  } catch (error) {
    console.error('[complete registration] detail unexpected error', error)
    return NextResponse.json({ error: 'Erreur serveur.' }, { status: 500 })
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const supabase = await createSupabaseServer()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Non authentifié.' }, { status: 401 })

    const parsed = completionSubmissionSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: 'Informations ou signature incomplètes.' }, { status: 400 })
    }
    const submission = parsed.data
    const now = new Date()
    if (!isCompletionAdult(submission.participant.birthDate, now)) {
      return NextResponse.json({ error: 'Le participant doit être majeur (18 ans révolus).' }, { status: 422 })
    }

    const { id } = await params
    const loaded = await loadCompletable(id, user.id)
    if (loaded.error) return loaded.error
    const { registration, admin } = loaded

    // The unique index (registration_id, context) makes a double submission fail here instead of storing two waivers.
    const { error: signatureError } = await admin.from('registration_signatures').insert(
      buildCompletionSignatureRecord(submission, {
        registrationId: registration.id,
        signerUserId: user.id,
        signerEmail: user.email,
        ipAddress: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null,
        userAgent: request.headers.get('user-agent'),
        now,
        document: fingerprintWaiver(),
      }),
    )
    if (signatureError) {
      const duplicate = signatureError.code === '23505'
      if (!duplicate) console.error('[complete registration] signature insert error', signatureError)
      return NextResponse.json(
        { error: duplicate ? 'Cette inscription est déjà finalisée.' : 'Impossible d’enregistrer ta signature. Réessaie.' },
        { status: duplicate ? 409 : 500 },
      )
    }

    if (submission.tshirtSize && !registration.tshirt_size) {
      const event = firstRelation(registration.event)
      if (await isTshirtOffered(admin, registration, parseTshirtQuota(event?.tshirt_offer_quota))) {
        const { error: tshirtError } = await admin
          .from('registrations')
          .update({ tshirt_size: submission.tshirtSize })
          .eq('id', registration.id)
        if (tshirtError) console.error('[complete registration] T-shirt size not saved', tshirtError)
      }
    }

    await sendTicket(registration, submission.participant, request.nextUrl.origin)

    return NextResponse.json({ success: true, registrationId: registration.id })
  } catch (error) {
    console.error('[complete registration] unexpected error', error)
    return NextResponse.json({ error: 'Erreur serveur.' }, { status: 500 })
  }
}
