import { NextResponse } from 'next/server'
import QRCode from 'qrcode'
import { QR_SCREEN_OPTIONS } from '@/lib/qrcode/screenOptions'
import { supabaseAdmin } from '@/lib/supabase/server'
import { resolveRequestUser } from '@/lib/auth/resolveRequestUser'
import { pickProviderAvatar } from '@/lib/account/avatar'
import { processAccountEngagementEmails } from '@/lib/email/engagement'
import { parseParticipantFromSignature } from '@/lib/account/participant'
import { listUnlockedRegistrationIds } from '@/lib/tickets/ticketTransfers'
import { getFlexibleRefundEligibility, type FlexibleRefundSubject } from '@/lib/tickets/flexibleTicket'
import { resolveTicketOperationsProfile } from '@/lib/tickets/operationsProfile'
import { isOpenFormatTicket, isRankedFormatTicket } from '@/lib/openSas'
import type { AccountParticipant } from '@/types/AccountRegistration'
import { firstNameFromUserMetadata } from '@/lib/account/profile'

export const runtime = 'nodejs'

/** A ticket with a fixed departure (FDR-0013) carries it in its operations config; used while the registration has none. */
const fixedStartTime = (config: unknown): string | null => {
  const profile = resolveTicketOperationsProfile(config as Record<string, unknown> | null)
  const value = (config as { fixed_start_time?: unknown } | null)?.fixed_start_time
  return profile.departureMode === 'fixed' && typeof value === 'string' ? value : null
}

/** `registrations.race_format` is only filled once a bib is assigned; until then the ticket name decides. */
const inferRaceFormat = (ticketName: string | null | undefined): 'open' | 'ranked' | null => {
  if (isRankedFormatTicket(ticketName)) return 'ranked'
  if (isOpenFormatTicket(ticketName)) return 'open'
  return null
}

const normalizeViewRegistration = (row: any) => ({
  ...row,
  registration_id: row.registration_id ?? row.id,
  registration_created_at: row.registration_created_at ?? row.created_at ?? null,
})

const firstRelation = <T,>(value: T | T[] | null | undefined): T | null => {
  if (!value) return null
  return Array.isArray(value) ? value[0] ?? null : value
}

const normalizeDirectRegistration = (row: any) => {
  const ticket = firstRelation(row.ticket)
  const event = firstRelation(row.event)
  const order = firstRelation(row.order)

  return {
    registration_id: row.id,
    user_id: row.user_id ?? null,
    checked_in: Boolean(row.checked_in),
    claim_status: row.claim_status ?? 'pending',
    qr_code_token: row.qr_code_token ?? null,
    created_at: row.created_at ?? null,
    registration_created_at: row.created_at ?? null,
    ticket_id: row.ticket_id ?? null,
    ticket_name: ticket?.name ?? null,
    event_id: row.event_id ?? null,
    event_title: event?.title ?? null,
    event_date: event?.date ?? null,
    event_location: event?.location ?? null,
    amount_total: order?.amount_total ?? null,
    currency: order?.currency ?? null,
    order_status: order?.status ?? null,
    invoice_url: order?.invoice_url ?? null,
    order_created_at: order?.created_at ?? null,
    email: row.email ?? null,
  }
}

export async function GET(request: Request) {
  try {
    const user = await resolveRequestUser(request)

    if (!user) {
      return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })
    }

    const admin = supabaseAdmin()

    const { data: profileData } = await admin
      .from('profiles')
      .select('first_name, last_name, phone, date_of_birth, sex, marketing_opt_in, role, avatar_url')
      .eq('id', user.id)
      .single()
    const profile =
      profileData !== null
        ? {
            ...profileData,
            // The stored photo (uploaded, or copied from Google at login) wins over raw provider metadata.
            avatar_url: profileData.avatar_url ?? pickProviderAvatar(user.user_metadata),
          }
        : null

    const byUserIdPromise = admin
      .from('my_registrations')
      .select('*')
      .eq('user_id', user.id)

    const byEmailPromise = user.email
      ? admin
          .from('my_registrations')
          .select('*')
          .eq('email', user.email)
      : Promise.resolve({ data: [], error: null } as { data: any[]; error: any })

    const [
      { data: registrationsByUserId, error: byUserIdError },
      { data: registrationsByEmail, error: byEmailError },
    ] = await Promise.all([byUserIdPromise, byEmailPromise])

    if (byUserIdError) {
      console.error('[account api] registrations by user id error', byUserIdError)
    }
    if (byEmailError) {
      console.error('[account api] registrations by email error', byEmailError)
    }

    const directByUserIdPromise = admin
      .from('registrations')
      .select(
        `
          id,
          user_id,
          email,
          checked_in,
          claim_status,
          qr_code_token,
          created_at,
          ticket_id,
          event_id,
          ticket:tickets(name),
          event:events(title, date, location),
          order:orders(status, amount_total, currency, invoice_url, created_at)
        `,
      )
      .eq('user_id', user.id)

    const directByEmailPromise = user.email
      ? admin
          .from('registrations')
          .select(
            `
              id,
              user_id,
              email,
              checked_in,
              claim_status,
              qr_code_token,
              created_at,
              ticket_id,
              event_id,
                  ticket:tickets(name),
              event:events(title, date, location),
              order:orders(status, amount_total, currency, invoice_url, created_at)
            `,
          )
          .eq('email', user.email)
      : Promise.resolve({ data: [], error: null } as { data: any[]; error: any })

    const [
      { data: directByUserId, error: directByUserIdError },
      { data: directByEmail, error: directByEmailError },
    ] = await Promise.all([directByUserIdPromise, directByEmailPromise])

    if (directByUserIdError) {
      console.error('[account api] direct registrations by user id error', directByUserIdError)
    }
    if (directByEmailError) {
      console.error('[account api] direct registrations by email error', directByEmailError)
    }

    const registrations = Array.from(
      new Map(
        [
          ...(registrationsByUserId ?? []).map(normalizeViewRegistration),
          ...(registrationsByEmail ?? []).map(normalizeViewRegistration),
          ...(directByUserId ?? []).map(normalizeDirectRegistration),
          ...(directByEmail ?? []).map(normalizeDirectRegistration),
        ].map((registration) => [registration.registration_id, registration]),
      ).values(),
    ).sort(
      (a, b) =>
        new Date(b.registration_created_at ?? b.created_at ?? 0).getTime() -
        new Date(a.registration_created_at ?? a.created_at ?? 0).getTime(),
    )

    const registrationIds = (registrations ?? []).map((registration) => registration.registration_id)
    const registrationMetaMap = new Map<
      string,
      {
        transfer_token: string | null
        approval_status: 'pending' | 'approved' | 'rejected'
        document_url: string | null
        start_time: string | null
        wave_index: number | null
        wave_capacity: number | null
        wave_position: number | null
        auto_assigned: boolean | null
        distance_ideal_km: number | null
        distance_min_km: number | null
        assignment_constraint_breached: boolean | null
        bib_number: number | null
        race_format: 'open' | 'ranked' | null
        order_id: string | null
        requires_document: boolean
        document_types: string[]
        cancelled: boolean
        refund: FlexibleRefundSubject | null
      }
    >()

    if (registrationIds.length > 0) {
      const { data: metaRows, error: metaError } = await admin
        .from('registrations')
        .select(
          `
          id,
          transfer_token,
          start_time,
          wave_index,
          wave_capacity,
          wave_position,
          auto_assigned,
          distance_ideal_km,
          distance_min_km,
          assignment_constraint_breached,
          bib_number,
          race_format,
          order_id,
          user_id,
          guarantor_user_id,
          checked_in,
          flexible_refund,
          paid_ticket_cents,
          cancelled_at,
          event:events(date),
          ticket:tickets(operations_config),
          order:orders(user_id)
        `,
        )
        .in('id', registrationIds)

      if (metaError) {
        console.error('[account api] registration meta error', metaError)
      } else if (metaRows) {
        for (const row of metaRows as any[]) {
          registrationMetaMap.set(row.id, {
            transfer_token: row.transfer_token ?? null,
            approval_status: 'approved',
            document_url: null,
            start_time: row.start_time ?? fixedStartTime(firstRelation<{ operations_config: unknown }>(row.ticket)?.operations_config),
            wave_index: typeof row.wave_index === 'number' ? row.wave_index : null,
            wave_capacity: typeof row.wave_capacity === 'number' ? row.wave_capacity : null,
            wave_position: typeof row.wave_position === 'number' ? row.wave_position : null,
            auto_assigned: typeof row.auto_assigned === 'boolean' ? row.auto_assigned : null,
            distance_ideal_km: typeof row.distance_ideal_km === 'number' ? row.distance_ideal_km : null,
            distance_min_km: typeof row.distance_min_km === 'number' ? row.distance_min_km : null,
            assignment_constraint_breached: typeof row.assignment_constraint_breached === 'boolean'
              ? row.assignment_constraint_breached
              : null,
            bib_number: typeof row.bib_number === 'number' ? row.bib_number : null,
            race_format: row.race_format === 'open' || row.race_format === 'ranked' ? row.race_format : null,
            order_id: row.order_id ?? null,
            requires_document: false,
            document_types: [],
            cancelled: Boolean(row.cancelled_at),
            refund: {
              flexible_refund: Boolean(row.flexible_refund),
              paid_ticket_cents: typeof row.paid_ticket_cents === 'number' ? row.paid_ticket_cents : null,
              cancelled_at: row.cancelled_at ?? null,
              checked_in: Boolean(row.checked_in),
              user_id: row.user_id ?? null,
              guarantor_user_id: row.guarantor_user_id ?? null,
              order_user_id: firstRelation<{ user_id: string | null }>(row.order)?.user_id ?? null,
              event_date: firstRelation<{ date: string | null }>(row.event)?.date ?? null,
            },
          })
        }
      }
    }

    // Identity typed at checkout lives in the signed waiver; read only the identity fields.
    const participantByRegistration = new Map<string, AccountParticipant>()
    if (registrationIds.length > 0) {
      const { data: signatureRows, error: signatureError } = await admin
        .from('registration_signatures')
        .select('registration_id, signature_data')
        .in('registration_id', registrationIds)
        // Oldest first: a transfer's signature (newer) must win over the buyer's.
        .order('signed_at', { ascending: true })

      if (signatureError) {
        console.error('[account api] registration signatures error', signatureError)
      }
      for (const row of (signatureRows ?? []) as Array<{ registration_id: string; signature_data: string | null }>) {
        const participant = parseParticipantFromSignature(row.signature_data)
        if (participant) participantByRegistration.set(row.registration_id, participant)
      }
    }

    const unlockedTransfers = await listUnlockedRegistrationIds(admin, registrationIds).catch((unlockedError) => {
      console.error('[account api] ticket transfers error', unlockedError)
      return new Set<string>()
    })

    const now = new Date()

    const allRegistrations = await Promise.all(
      (registrations ?? []).map(async (registration) => {
        const meta = registrationMetaMap.get(registration.registration_id) ?? {
          transfer_token: null,
          approval_status: 'approved' as const,
          document_url: null,
          start_time: null,
          wave_index: null,
          wave_capacity: null,
          wave_position: null,
          auto_assigned: null,
          distance_ideal_km: null,
          distance_min_km: null,
          assignment_constraint_breached: null,
          bib_number: null,
          race_format: null,
          order_id: null,
          requires_document: false,
          document_types: [],
          cancelled: false,
          refund: null,
        }

        const refundEligibility = meta.refund ? getFlexibleRefundEligibility(meta.refund, user.id, now) : null

        const qrCodeDataUrl =
          registration.qr_code_token && registration.qr_code_token.length > 0
            ? await QRCode.toDataURL(registration.qr_code_token, QR_SCREEN_OPTIONS)
            : null

        return {
          ...registration,
          transfer_token: meta.transfer_token,
          approval_status: meta.approval_status,
          document_url: meta.document_url,
          start_time: meta.start_time,
          wave_index: meta.wave_index,
          wave_capacity: meta.wave_capacity,
          wave_position: meta.wave_position,
          auto_assigned: meta.auto_assigned,
          distance_ideal_km: meta.distance_ideal_km,
          distance_min_km: meta.distance_min_km,
          assignment_constraint_breached: meta.assignment_constraint_breached,
          bib_number: meta.bib_number,
          race_format: meta.race_format ?? inferRaceFormat((registration as { ticket_name?: string | null }).ticket_name),
          order_id: meta.order_id,
          participant: participantByRegistration.get(registration.registration_id) ?? null,
          transfer_unlocked: unlockedTransfers.has(registration.registration_id),
          cancelled: meta.cancelled,
          flexible_refund: Boolean(meta.refund?.flexible_refund),
          flexible_refund_amount_cents: refundEligibility?.eligible ? refundEligibility.amountCents : null,
          flexible_refund_deadline: refundEligibility?.eligible ? refundEligibility.deadline.toISOString() : null,
          requires_document: false,
          required_document_types: [],
          uploaded_document_types: [],
          documents_count: 0,
          required_documents_count: 0,
          documents_complete: true,
          document_requires_attention: false,
          qr_code_data_url: qrCodeDataUrl,
        }
      }),
    )

    // A bib cancelled under the flexible option is gone for its holder (the refund email is the trace).
    const registrationsWithQr = allRegistrations.filter((registration) => !registration.cancelled)

    const totalEvents = registrationsWithQr.length
    const checkedInEvents = registrationsWithQr.filter((entry) => entry.checked_in).length
    const upcomingEvents = registrationsWithQr.filter((entry) => {
      if (!entry.event_date) return false
      const eventDate = new Date(entry.event_date)
      return eventDate > now
    }).length

    await processAccountEngagementEmails({
      userId: user.id,
      email: user.email ?? '',
      firstName: profile?.first_name ?? firstNameFromUserMetadata(user.user_metadata),
      userCreatedAt: user.created_at ?? null,
      profile,
    })

    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        user_metadata: user.user_metadata,
        created_at: user.created_at,
      },
      profile,
      stats: {
        totalEvents,
        checkedInEvents,
        upcomingEvents,
      },
      registrations: registrationsWithQr,
    })
  } catch (err) {
    console.error('[account api] unexpected error', err)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
