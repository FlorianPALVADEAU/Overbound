import { beforeEach, describe, expect, it, vi } from 'vitest'

const { createSupabaseServerMock, supabaseAdminMock } = vi.hoisted(() => ({
  createSupabaseServerMock: vi.fn(),
  supabaseAdminMock: vi.fn(),
}))
vi.mock('@/lib/supabase/server', () => ({ createSupabaseServer: createSupabaseServerMock, supabaseAdmin: supabaseAdminMock }))

import { GET } from './route'

const GROUP = { id: 'g1', name: 'Majin TEAM', captain_id: 'u-cap', invite_code: 'C7F4037E', anchor_event_id: 'event-1', anchor_wave_index: 1, anchor_start_time: null, created_at: '2026-01-01' }

const buildAdmin = (options: { anchorEventId: string | null; registrations: unknown[] }) => {
  const registrationsIn = vi.fn().mockResolvedValue({ data: options.registrations, error: null })
  const admin = {
    from: vi.fn((table: string) => {
      if (table === 'groups') {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { ...GROUP, anchor_event_id: options.anchorEventId }, error: null }) }) }) }
      }
      if (table === 'group_members') {
        return {
          select: (columns: string) =>
            columns.includes('group_id')
              ? { eq: () => ({ maybeSingle: async () => ({ data: { group_id: 'g1', role: 'member' }, error: null }) }) }
              : { eq: () => ({ order: async () => ({ data: [{ id: 'm1', profile_id: 'u-cap', role: 'captain', joined_at: '2026-01-01' }], error: null }) }) },
        }
      }
      if (table === 'profiles') {
        return { select: () => ({ in: async () => ({ data: [{ id: 'u-cap', first_name: 'Marine', last_name: 'Datin', avatar_url: null }] }) }) }
      }
      if (table === 'registrations') {
        return { select: () => ({ eq: () => ({ is: () => ({ in: registrationsIn }) }) }) }
      }
      throw new Error(`unexpected table ${table}`)
    }),
    auth: { admin: { getUserById: vi.fn(async () => ({ data: { user: { email: 'marinewagner@free.fr' } } })) } },
  }
  return { admin, registrationsIn }
}

describe('GET /api/groups/my guest tickets', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    createSupabaseServerMock.mockResolvedValue({ auth: { getUser: async () => ({ data: { user: { id: 'u-cap' } } }) } })
  })

  it('returns the unclaimed ticket of the order with a masked email, never the full one', async () => {
    const { admin } = buildAdmin({
      anchorEventId: 'event-1',
      registrations: [
        { id: 'r1', user_id: 'u-cap', email: 'marinewagner@free.fr', bib_number: 104, companion_of: null, cancelled_at: null },
        { id: 'r2', user_id: 'u-cap', email: 'datnwagm@free.fr', bib_number: 105, companion_of: null, cancelled_at: null },
      ],
    })
    supabaseAdminMock.mockReturnValue(admin)

    const response = await GET()
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.members).toHaveLength(1)
    expect(body.guest_tickets).toEqual([{ registration_id: 'r2', masked_email: 'da***@free.fr', owner_profile_id: 'u-cap', bib_number: 105 }])
    expect(JSON.stringify(body)).not.toContain('datnwagm')
  })

  it('returns no guest ticket and skips the registrations read when the group has no anchor', async () => {
    const { admin, registrationsIn } = buildAdmin({ anchorEventId: null, registrations: [] })
    supabaseAdminMock.mockReturnValue(admin)

    const body = await (await GET()).json()

    expect(body.guest_tickets).toEqual([])
    expect(registrationsIn).not.toHaveBeenCalled()
  })

  it('rejects an unauthenticated request', async () => {
    createSupabaseServerMock.mockResolvedValue({ auth: { getUser: async () => ({ data: { user: null } }) } })
    expect((await GET()).status).toBe(401)
  })
})
