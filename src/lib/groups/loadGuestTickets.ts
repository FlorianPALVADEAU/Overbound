import {
  findGuestTickets,
  toPublicGuestTicket,
  type GroupRegistrationRow,
  type PublicGuestTicket,
} from '@/lib/groups/guestTickets'

/** Sous-ensemble du client admin Supabase utilisé ici (facilite le test). */
export interface GuestTicketsClient {
  from(table: 'registrations'): {
    select(columns: string): {
      eq(column: string, value: string): {
        is(column: string, value: null): {
          in(column: string, values: string[]): PromiseLike<{ data: unknown[] | null; error: unknown }>
        }
      }
    }
  }
  auth: {
    admin: { getUserById(id: string): PromiseLike<{ data: { user: { email?: string | null } | null } }> }
  }
}

/**
 * Billets de l'événement d'ancrage détenus par les membres mais destinés à des invités sans compte.
 * Un échec de lecture donne une liste vide : la vue du groupe reste affichée sans cette section.
 */
export const loadPublicGuestTickets = async (
  admin: GuestTicketsClient,
  anchorEventId: string | null,
  memberProfileIds: string[],
): Promise<PublicGuestTicket[]> => {
  if (!anchorEventId || memberProfileIds.length === 0) return []

  const { data, error } = await admin
    .from('registrations')
    .select('id, user_id, email, bib_number, companion_of, cancelled_at')
    .eq('event_id', anchorEventId)
    .is('cancelled_at', null)
    .in('user_id', memberProfileIds)
  if (error) {
    console.error('[groups] guest tickets fetch error', error)
    return []
  }

  const rows = (data ?? []) as GroupRegistrationRow[]
  const ownerIds = [...new Set(rows.map((row) => row.user_id).filter((id): id is string => Boolean(id)))]
  const ownerEmails = new Map<string, string | null>()
  await Promise.all(
    ownerIds.map(async (ownerId) => {
      const { data: owner } = await admin.auth.admin.getUserById(ownerId)
      ownerEmails.set(ownerId, owner.user?.email ?? null)
    }),
  )

  return findGuestTickets(rows, ownerEmails).map(toPublicGuestTicket)
}
