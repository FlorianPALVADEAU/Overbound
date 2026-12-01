import type { PublicGuestTicket } from '@/lib/groups/guestTickets'

export type GroupRole = 'captain' | 'member'

export interface GroupMember {
  id: string
  profile_id: string
  role: GroupRole
  joined_at: string
  first_name: string | null
  last_name: string | null
  email: string | null
  avatar_url?: string | null
}

export interface Group {
  id: string
  name: string
  captain_id: string
  invite_code: string
  anchor_event_id: string | null
  anchor_wave_index: number | null
  anchor_start_time: string | null
  created_at: string
  members: GroupMember[]
  /** Billets de l'événement d'ancrage achetés par un membre pour un invité sans compte. */
  guest_tickets: PublicGuestTicket[]
}
