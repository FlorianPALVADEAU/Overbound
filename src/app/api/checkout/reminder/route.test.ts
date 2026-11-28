import { beforeEach, describe, expect, it, vi } from 'vitest'

const { supabaseAdminMock } = vi.hoisted(() => ({ supabaseAdminMock: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ supabaseAdmin: supabaseAdminMock }))
vi.mock('@/lib/sentry', () => ({ captureException: vi.fn() }))

import { POST } from './route'

const EVENT_ID = '11111111-1111-4111-8111-111111111111'
const FUTURE = new Date(Date.now() + 30 * 86_400_000).toISOString()

const request = (body: unknown) =>
  new Request('http://localhost/api/checkout/reminder', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }) as never

const admin = (options: { event?: Record<string, unknown> | null; upsertError?: unknown }) => {
  const upsert = vi.fn().mockResolvedValue({ error: options.upsertError ?? null })
  supabaseAdminMock.mockReturnValue({
    from: (table: string) =>
      table === 'events'
        ? { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: options.event === undefined ? { id: EVENT_ID, status: 'on_sale', date: FUTURE, sales_start: null } : options.event }) }) }) }
        : { upsert },
  })
  return upsert
}

describe('POST /api/checkout/reminder', () => {
  beforeEach(() => vi.clearAllMocks())

  it('stores the request with the lowercased address and the consent text', async () => {
    const upsert = admin({})
    const response = await POST(request({ eventId: EVENT_ID, email: ' Visiteur@Example.com ' }))
    expect(response.status).toBe(200)
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'visiteur@example.com', event_id: EVENT_ID, consent_text: expect.stringContaining('un seul email') }),
      { onConflict: 'email,event_id', ignoreDuplicates: true },
    )
  })

  it('refuses a malformed address without touching the database', async () => {
    const upsert = admin({})
    expect((await POST(request({ eventId: EVENT_ID, email: 'nope' }))).status).toBe(400)
    expect(upsert).not.toHaveBeenCalled()
  })

  it('refuses an unknown event and an event that is not on sale', async () => {
    const upsert = admin({ event: null })
    expect((await POST(request({ eventId: EVENT_ID, email: 'a@b.fr' }))).status).toBe(404)
    admin({ event: { id: EVENT_ID, status: 'draft', date: FUTURE, sales_start: null } })
    expect((await POST(request({ eventId: EVENT_ID, email: 'a@b.fr' }))).status).toBe(409)
    expect(upsert).not.toHaveBeenCalled()
  })

  it('reports a database failure instead of pretending the reminder is set', async () => {
    admin({ upsertError: new Error('db down') })
    expect((await POST(request({ eventId: EVENT_ID, email: 'a@b.fr' }))).status).toBe(500)
  })
})
