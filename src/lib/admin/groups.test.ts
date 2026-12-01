import { describe, expect, it } from 'vitest'
import { hydrateAdminGroups, memberRefundedAt } from './groups'

const GROUP_ID = '56e08f7d-24c3-44be-b123-4f034c669909'
const PROFILE_ID = '0d0272d2-647c-4b7b-8c68-3c9a3ecb99d9'

describe('hydrateAdminGroups', () => {
  it('hydrates members, captain source and global profile ids', () => {
    const result = hydrateAdminGroups(
      [{
        id: GROUP_ID,
        name: 'Les loups',
        captain_id: PROFILE_ID,
        invite_code: 'LOUPS',
        anchor_event_id: null,
        anchor_wave_index: null,
        anchor_start_time: null,
        anchor_initialized_by: 'creator',
        anchor_initialized_from_profile_id: PROFILE_ID,
        anchor_initialized_at: null,
        created_at: '2026-09-01T00:00:00Z',
      }],
      [{ id: 'member-1', group_id: GROUP_ID, profile_id: PROFILE_ID, role: 'captain', joined_at: '2026-09-01T00:00:00Z' }],
      [{ id: PROFILE_ID, first_name: 'Camille', last_name: 'Martin' }],
      [{ id: PROFILE_ID, email: 'camille@example.com' }],
    )

    expect(result.memberProfileIds).toEqual([PROFILE_ID])
    expect(result.groups[0]).toMatchObject({
      anchor_initialized_from_profile_name: 'Camille Martin',
      members: [{ profile_id: PROFILE_ID, first_name: 'Camille', last_name: 'Martin', email: 'camille@example.com' }],
    })
  })

  it('returns a safe empty result when optional source rows are absent', () => {
    expect(hydrateAdminGroups()).toEqual({ groups: [], memberProfileIds: [] })
  })
})

describe('memberRefundedAt', () => {
  const EVENT_ID = 'event-1'
  const row = (patch: Partial<{ user_id: string; event_id: string; cancelled_at: string | null }>) => ({
    user_id: PROFILE_ID,
    event_id: EVENT_ID,
    cancelled_at: null,
    ...patch,
  })

  it('returns the latest refund date when every bib on the anchor event was refunded', () => {
    const rows = [
      row({ cancelled_at: '2026-10-01T10:00:00Z' }),
      row({ cancelled_at: '2026-10-03T10:00:00Z' }),
      row({ event_id: 'other-event' }),
    ]
    expect(memberRefundedAt(rows, PROFILE_ID, EVENT_ID)).toBe('2026-10-03T10:00:00Z')
  })

  it('returns null while the member still holds an active bib', () => {
    const rows = [row({ cancelled_at: '2026-10-01T10:00:00Z' }), row({})]
    expect(memberRefundedAt(rows, PROFILE_ID, null)).toBeNull()
  })

  it('returns null for a member without any bib', () => {
    expect(memberRefundedAt([row({ user_id: 'someone-else', cancelled_at: '2026-10-01T10:00:00Z' })], PROFILE_ID, null)).toBeNull()
  })
})

describe('hydrateAdminGroups guest tickets', () => {
  const EVENT = 'event-1'
  const group = {
    id: GROUP_ID, name: 'Majin', captain_id: PROFILE_ID, invite_code: 'M', anchor_event_id: EVENT, anchor_wave_index: 1,
    anchor_start_time: null, anchor_initialized_by: null, anchor_initialized_from_profile_id: null, anchor_initialized_at: null, created_at: '2026-01-01',
  }
  const members = [{ id: 'm1', group_id: GROUP_ID, profile_id: PROFILE_ID, role: 'captain' as const, joined_at: '2026-01-01' }]
  const users = [{ id: PROFILE_ID, email: 'marinewagner@free.fr' }]
  const reg = (patch: Record<string, unknown>) => ({ id: 'r1', user_id: PROFILE_ID, event_id: EVENT, cancelled_at: null, email: 'marinewagner@free.fr', bib_number: 104, companion_of: null, ...patch })

  it('exposes the full email of the guest ticket to the admin', () => {
    const { groups } = hydrateAdminGroups([group], members, [], users, [reg({}), reg({ id: 'r2', email: 'datnwagm@free.fr', bib_number: 105 })])
    expect(groups[0].guest_tickets).toEqual([{ registration_id: 'r2', email: 'datnwagm@free.fr', owner_profile_id: PROFILE_ID, bib_number: 105 }])
  })

  it('ignores tickets of other events, of non-members and cancelled ones', () => {
    const { groups } = hydrateAdminGroups([group], members, [], users, [
      reg({ id: 'a', event_id: 'other', email: 'x@y.fr' }),
      reg({ id: 'b', user_id: 'stranger', email: 'x@y.fr' }),
      reg({ id: 'c', email: 'x@y.fr', cancelled_at: '2026-02-01' }),
    ])
    expect(groups[0].guest_tickets).toEqual([])
  })

  it('has no guest tickets when the group has no anchor event', () => {
    const { groups } = hydrateAdminGroups([{ ...group, anchor_event_id: null }], members, [], users, [reg({ email: 'x@y.fr' })])
    expect(groups[0].guest_tickets).toEqual([])
  })

  it('skips registration rows that lack the guest fields', () => {
    const { groups } = hydrateAdminGroups([group], members, [], users, [{ user_id: PROFILE_ID, event_id: EVENT, cancelled_at: null }])
    expect(groups[0].guest_tickets).toEqual([])
  })
})
