import { useQuery } from '@tanstack/react-query'
import type { Event } from '@/types/Event'
import type { Ticket } from '@/types/Ticket'
import type { Upsell } from '@/types/Upsell'
import type { EventPriceTier } from '@/types/EventPriceTier'
import type { TshirtOffer } from '@/lib/tshirtOffer'
import { getHolderKey } from '@/lib/checkout/holderKey'

export interface EventRegisterDataResponse {
  event: Event & { tickets?: Ticket[]; price_tiers?: EventPriceTier[] }
  tickets: Ticket[]
  upsells: Upsell[]
  availableSpots: number
  tshirtOffer: TshirtOffer | null
  /** Active registrations per price tier, for the same tier seating as the payment API. */
  tierRegistrationCounts: Record<string, number>
  user: {
    id: string
    email: string
  } | null
}

export const eventRegisterDataKey = (eventId: string, ticketId?: string | null) =>
  ['events', eventId, 'register-data', ticketId] as const

const fetchEventRegisterData = async (eventId: string, initialTicketId?: string | null) => {
  const params = new URLSearchParams()
  if (initialTicketId) {
    params.set('ticket', initialTicketId)
  }
  const holder = getHolderKey()
  if (holder) params.set('holder', holder)
  const response = await fetch(
    `/api/events/${eventId}/register-data${params.toString() ? `?${params.toString()}` : ''}`,
    { cache: 'no-store' },
  )
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}))
    throw new Error(payload.error || 'Impossible de récupérer les informations de l\'événement')
  }
  return (await response.json()) as EventRegisterDataResponse
}

export const useEventRegisterData = (
  eventId: string,
  initialTicketId?: string | null,
  options?: { enabled?: boolean },
) =>
  useQuery<EventRegisterDataResponse, Error>({
    queryKey: eventRegisterDataKey(eventId, initialTicketId),
    queryFn: () => fetchEventRegisterData(eventId, initialTicketId),
    enabled: options?.enabled ?? Boolean(eventId),
  })
