import { describe, expect, it, vi } from 'vitest'
import { loadPublicGuestTickets, type GuestTicketsClient } from './loadGuestTickets'

interface Row {
  id: string
  user_id: string | null
  email: string | null
  bib_number: number | null
  companion_of: string | null
  cancelled_at: string | null
}

const buildClient = (result: { data: Row[] | null; error: unknown }, emails: Record<string, string | null>) => {
  const inMock = vi.fn().mockResolvedValue(result)
  const isMock = vi.fn().mockReturnValue({ in: inMock })
  const eqMock = vi.fn().mockReturnValue({ is: isMock })
  const selectMock = vi.fn().mockReturnValue({ eq: eqMock })
  const getUserById = vi.fn(async (id: string) => ({ data: { user: id in emails ? { email: emails[id] } : null } }))
  const client = { from: vi.fn().mockReturnValue({ select: selectMock }), auth: { admin: { getUserById } } } as unknown as GuestTicketsClient
  return { client, selectMock, eqMock, isMock, inMock, getUserById }
}

const row = (overrides: Partial<Row>): Row => ({
  id: 'r1',
  user_id: 'u1',
  email: 'marinewagner@free.fr',
  bib_number: 104,
  companion_of: null,
  cancelled_at: null,
  ...overrides,
})

describe('loadPublicGuestTickets', () => {
  it('returns the second ticket of a buyer with a masked email (Majin case)', async () => {
    const { client, eqMock, isMock, inMock } = buildClient(
      { data: [row({}), row({ id: 'r2', email: 'datnwagm@free.fr', bib_number: 105 })], error: null },
      { u1: 'marinewagner@free.fr' },
    )
    const tickets = await loadPublicGuestTickets(client, 'event-1', ['u1', 'u2'])
    expect(tickets).toEqual([{ registration_id: 'r2', masked_email: 'da***@free.fr', owner_profile_id: 'u1', bib_number: 105 }])
    expect(eqMock).toHaveBeenCalledWith('event_id', 'event-1')
    expect(isMock).toHaveBeenCalledWith('cancelled_at', null)
    expect(inMock).toHaveBeenCalledWith('user_id', ['u1', 'u2'])
  })

  it('does not touch the database when the group has no anchor event or no member', async () => {
    const { client } = buildClient({ data: [], error: null }, {})
    expect(await loadPublicGuestTickets(client, null, ['u1'])).toEqual([])
    expect(await loadPublicGuestTickets(client, 'event-1', [])).toEqual([])
    expect(client.from).not.toHaveBeenCalled()
  })

  it('returns an empty list instead of failing when the registrations read fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { client, getUserById } = buildClient({ data: null, error: { message: 'boom' } }, {})
    expect(await loadPublicGuestTickets(client, 'event-1', ['u1'])).toEqual([])
    expect(getUserById).not.toHaveBeenCalled()
    errorSpy.mockRestore()
  })

  it('looks each owner up once, even with several tickets', async () => {
    const { client, getUserById } = buildClient(
      { data: [row({}), row({ id: 'r2', email: 'a@x.fr' }), row({ id: 'r3', email: 'b@x.fr' })], error: null },
      { u1: 'marinewagner@free.fr' },
    )
    const tickets = await loadPublicGuestTickets(client, 'event-1', ['u1'])
    expect(tickets).toHaveLength(2)
    expect(getUserById).toHaveBeenCalledTimes(1)
  })

  it('lists nothing when the owner account email cannot be read', async () => {
    const { client } = buildClient({ data: [row({ email: 'other@x.fr' })], error: null }, {})
    expect(await loadPublicGuestTickets(client, 'event-1', ['u1'])).toEqual([])
  })
})
