import { formatProfileName } from '@/lib/account/profile'
import { findGuestTickets, type GuestTicket } from '@/lib/groups/guestTickets'

export interface AdminGroupRow {
  id: string
  name: string
  captain_id: string
  invite_code: string
  anchor_event_id: string | null
  anchor_wave_index: number | null
  anchor_start_time: string | null
  anchor_initialized_by: 'creator' | 'member_join' | 'admin_manual' | null
  anchor_initialized_from_profile_id: string | null
  anchor_initialized_at: string | null
  created_at: string
}

export interface AdminGroupMemberRow {
  id: string
  group_id: string
  profile_id: string
  role: 'captain' | 'member'
  joined_at: string
}

export interface MemberRegistrationRow {
  user_id: string | null
  event_id: string | null
  cancelled_at: string | null
  /** Champs nécessaires pour repérer les billets d'invités ; absents = ligne ignorée pour cette liste. */
  id?: string
  email?: string | null
  bib_number?: number | null
  companion_of?: string | null
}

export interface HydratedAdminGroup extends AdminGroupRow {
  anchor_initialized_from_profile_name: string | null
  /** Billets de l'événement d'ancrage achetés par un membre pour un invité sans compte. */
  guest_tickets: GuestTicket[]
  members: Array<
    AdminGroupMemberRow & {
      first_name: string | null
      last_name: string | null
      email: string | null
      avatar_url: string | null
      refunded_at: string | null
    }
  >
}

export interface AdminAuthUserLike {
  id: string
  email?: string | null
}

/**
 * A member counts as refunded when every bib they hold (on the group's anchor
 * event when there is one) was cancelled and refunded. Returns the latest
 * cancellation date, or null while at least one bib is still active.
 */
export function memberRefundedAt(
  registrations: readonly MemberRegistrationRow[],
  profileId: string,
  anchorEventId: string | null,
): string | null {
  const held = registrations.filter(
    (registration) =>
      registration.user_id === profileId && (anchorEventId === null || registration.event_id === anchorEventId),
  )
  if (held.length === 0 || held.some((registration) => !registration.cancelled_at)) return null
  return held.map((registration) => registration.cancelled_at as string).sort().at(-1) ?? null
}

function guestTicketsOf(
  group: AdminGroupRow,
  members: HydratedAdminGroup['members'],
  registrationsRows: readonly MemberRegistrationRow[],
  ownerEmails: ReadonlyMap<string, string | null>,
): GuestTicket[] {
  if (!group.anchor_event_id) return []
  const memberIds = new Set(members.map((member) => member.profile_id))
  const rows = registrationsRows.flatMap((row) =>
    row.id && row.user_id && row.event_id === group.anchor_event_id && memberIds.has(row.user_id)
      ? [{ id: row.id, user_id: row.user_id, email: row.email ?? null, bib_number: row.bib_number ?? null, companion_of: row.companion_of ?? null, cancelled_at: row.cancelled_at }]
      : [],
  )
  return findGuestTickets(rows, ownerEmails)
}

export function hydrateAdminGroups(
  groupsRows: readonly AdminGroupRow[] = [],
  membersRows: readonly AdminGroupMemberRow[] = [],
  profilesRows: ReadonlyArray<{ id: string; first_name: string | null; last_name: string | null; avatar_url?: string | null }> = [],
  authUsers: readonly AdminAuthUserLike[] = [],
  registrationsRows: readonly MemberRegistrationRow[] = [],
): { groups: HydratedAdminGroup[]; memberProfileIds: string[] } {
  const profileMap = new Map(profilesRows.map((profile) => [profile.id, { first_name: profile.first_name, last_name: profile.last_name }]))
  const avatarMap = new Map(profilesRows.map((profile) => [profile.id, profile.avatar_url ?? null]))
  const emailMap = new Map(authUsers.map((user) => [user.id, user.email ?? null]))
  const anchorEventByGroup = new Map(groupsRows.map((group) => [group.id, group.anchor_event_id]))
  const membersByGroup = new Map<string, HydratedAdminGroup['members']>()

  for (const member of membersRows) {
    const groupMembers = membersByGroup.get(member.group_id) ?? []
    groupMembers.push({
      ...member,
      first_name: profileMap.get(member.profile_id)?.first_name ?? null,
      last_name: profileMap.get(member.profile_id)?.last_name ?? null,
      email: emailMap.get(member.profile_id) ?? null,
      avatar_url: avatarMap.get(member.profile_id) ?? null,
      refunded_at: memberRefundedAt(registrationsRows, member.profile_id, anchorEventByGroup.get(member.group_id) ?? null),
    })
    membersByGroup.set(member.group_id, groupMembers)
  }

  const memberProfileIds = [...new Set(membersRows.map((member) => member.profile_id))]
  const groups = groupsRows.map((group) => ({
    ...group,
    guest_tickets: guestTicketsOf(group, membersByGroup.get(group.id) ?? [], registrationsRows, emailMap),
    anchor_initialized_from_profile_name: group.anchor_initialized_from_profile_id
      ? formatProfileName(profileMap.get(group.anchor_initialized_from_profile_id)) ?? null
      : null,
    members: membersByGroup.get(group.id) ?? [],
  }))

  return { groups, memberProfileIds }
}
