import { NextResponse } from 'next/server'
import { createSupabaseServer, supabaseAdmin } from '@/lib/supabase/server'
import { getEffectiveEventStatus, isEventOpenForRegistration } from '@/lib/events/registrationStatus'
import { fetchTierRegistrationCounts } from '@/lib/orderPricing/server'
import { sumActiveHolds } from '@/lib/checkout/seatHoldServer'
import { loadTshirtOffer } from '@/lib/tshirtOfferServer'

export const runtime = 'nodejs'

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params
    const supabase = await createSupabaseServer()
    const admin = supabaseAdmin()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    // Détecte si c'est un UUID ou un slug
    const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)

    const { data: event, error: eventError } = await supabase
      .from('events')
      .select(
        `*,
        tickets (
          id,
          name,
          description,
          final_price_cents,
          currency,
          max_participants,
          requires_document,
          document_types,
          operations_config,
          race:races!tickets_race_id_fkey (
            id,
            name,
            type,
            difficulty,
            target_public,
            distance_km,
            description,
            is_universal
          )
        ),
        price_tiers:event_price_tiers(*)
      `,
      )
      .eq(isUUID ? 'id' : 'slug', id)
      .single()

    if (eventError || !event) {
      return NextResponse.json({ error: 'Événement introuvable' }, { status: 404 })
    }

    const effectiveStatus = getEffectiveEventStatus(event)
    const eventWithEffectiveStatus = {
      ...event,
      status: effectiveStatus,
    }

    if (!isEventOpenForRegistration(eventWithEffectiveStatus)) {
      return NextResponse.json({ error: "Les inscriptions ne sont pas encore ouvertes pour cet événement." }, { status: 409 })
    }

    const { count: totalRegistrations } = await admin
      .from('registrations')
      .select('*', { count: 'exact', head: true })
      .eq('event_id', event.id)
      .is('cancelled_at', null)

    // Seats held by other visitors are out of sale for a few minutes; the visitor's own hold is not.
    const holderKey = new URL(request.url).searchParams.get('holder')
    const heldByOthers = await sumActiveHolds(admin, event.id, holderKey)
    const availableSpots = Math.max((event.capacity || 0) - (totalRegistrations || 0) - heldByOthers, 0)
    // Same tier seating as the payment API, so the checkout shows the price that will be charged.
    const tierRegistrationCounts = await fetchTierRegistrationCounts(admin, event.id)

    // Get registration counts per ticket
    const ticketIds = (event.tickets || []).map((t: { id: string }) => t.id)
    const { data: ticketRegistrations } = await admin
      .from('registrations')
      .select('ticket_id')
      .eq('event_id', event.id)
      .in('ticket_id', ticketIds)
      .is('cancelled_at', null)

    // Count registrations per ticket
    const registrationCountsByTicket: Record<string, number> = {}
    for (const reg of ticketRegistrations || []) {
      if (reg.ticket_id) {
        registrationCountsByTicket[reg.ticket_id] = (registrationCountsByTicket[reg.ticket_id] || 0) + 1
      }
    }

    // Enrich tickets with registration counts
    const ticketsWithCounts = (event.tickets || []).map((ticket: { id: string; max_participants: number }) => ({
      ...ticket,
      requires_document: false,
      document_types: [],
      current_registrations: registrationCountsByTicket[ticket.id] || 0,
    }))

    const { data: upsellsData, error: upsellError } = await supabase
      .from('upsells')
      .select('*, images:upsell_images(*)')
      .eq('is_active', true)
      .or(`event_id.eq.${event.id},event_id.is.null`)
      .order('created_at', { ascending: false })

    if (upsellError) {
      console.error('[register-data] upsell fetch error', upsellError)
      return NextResponse.json(
        { error: 'Impossible de charger les options additionnelles.' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      event: eventWithEffectiveStatus,
      tickets: ticketsWithCounts,
      upsells: (upsellsData ?? []).map((upsell) => ({
        ...upsell,
        images: (upsell.images ?? []).map((image: { source: string; storage_path: string | null; external_url: string | null }) => ({
          ...image,
          url: image.source === 'upload' && image.storage_path
            ? supabase.storage.from('upsell-images').getPublicUrl(image.storage_path).data.publicUrl
            : image.external_url,
        })),
      })),
      availableSpots,
      tshirtOffer: await loadTshirtOffer(admin, event),
      tierRegistrationCounts,
      user: user
        ? {
            id: user.id,
            email: user.email ?? '',
          }
        : null,
    })
  } catch (error) {
    console.error('[register-data] unexpected error', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
