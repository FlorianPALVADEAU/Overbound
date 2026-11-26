import { beforeEach, describe, expect, it, vi } from 'vitest'

const { supabaseAdminMock } = vi.hoisted(() => ({ supabaseAdminMock: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ supabaseAdmin: supabaseAdminMock }))
vi.mock('@/lib/sentry', () => ({ captureException: vi.fn() }))

import { DELETE, POST } from './route'

const EVENT_ID = '11111111-1111-4111-8111-111111111111'
const KEY = 'holder-key-0123456789'
const FUTURE = new Date(Date.now() + 30 * 86_400_000).toISOString()

const request = (method: 'POST' | 'DELETE', body: unknown) =>
  new Request('http://localhost/api/checkout/hold', {
    method,
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.7' },
    body: JSON.stringify(body),
  }) as never

const admin = (options: { event?: Record<string, unknown> | null; rpc?: { data: unknown; error: unknown } }) => {
  const rpc = vi.fn().mockResolvedValue(options.rpc ?? { data: [], error: null })
  supabaseAdminMock.mockReturnValue({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: options.event === undefined ? { id: EVENT_ID, status: 'on_sale', date: FUTURE, sales_start: null } : options.event }) }) }) }),
    rpc,
  })
  return rpc
}

describe('POST /api/checkout/hold', () => {
  beforeEach(() => vi.clearAllMocks())

  it('refuses a malformed body', async () => {
    admin({})
    expect((await POST(request('POST', { eventId: 'nope', holderKey: KEY, seats: 1 }))).status).toBe(400)
    expect((await POST(request('POST', { eventId: EVENT_ID, holderKey: 'short', seats: 1 }))).status).toBe(400)
  })

  it('returns the deadline decided by the database when seats are held', async () => {
    const rpc = admin({ rpc: { data: [{ out_held: true, out_reason: 'HELD', out_seats: 2, out_expires_at: '2026-12-01T10:15:00Z' }], error: null } })
    const response = await POST(request('POST', { eventId: EVENT_ID, holderKey: KEY, seats: 2 }))
    expect(await response.json()).toEqual({ held: true, seats: 2, expiresAt: '2026-12-01T10:15:00Z' })
    expect(rpc).toHaveBeenCalledWith('reserve_checkout_seats', expect.objectContaining({ p_event_id: EVENT_ID, p_holder_key: KEY, p_seats: 2, p_ttl_seconds: 900 }))
  })

  it('answers "not held" with the reason when a ceiling is reached, without an error status', async () => {
    admin({ rpc: { data: [{ out_held: false, out_reason: 'HOLD_CEILING', out_seats: 0, out_expires_at: null }], error: null } })
    const response = await POST(request('POST', { eventId: EVENT_ID, holderKey: KEY, seats: 3 }))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ held: false, reason: 'HOLD_CEILING' })
  })

  it('holds nothing for an event that is not on sale', async () => {
    const rpc = admin({ event: { id: EVENT_ID, status: 'draft', date: FUTURE, sales_start: null } })
    expect(await (await POST(request('POST', { eventId: EVENT_ID, holderKey: KEY, seats: 1 }))).json()).toEqual({ held: false, reason: 'EVENT_CLOSED' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('never blocks the purchase when the database fails', async () => {
    admin({ rpc: { data: null, error: new Error('db down') } })
    const response = await POST(request('POST', { eventId: EVENT_ID, holderKey: KEY, seats: 1 }))
    expect(response.status).toBe(200)
    expect((await response.json()).held).toBe(false)
  })
})

describe('DELETE /api/checkout/hold', () => {
  it('releases the hold of the browser', async () => {
    const rpc = admin({ rpc: { data: null, error: null } })
    expect(await (await DELETE(request('DELETE', { eventId: EVENT_ID, holderKey: KEY }))).json()).toEqual({ released: true })
    expect(rpc).toHaveBeenCalledWith('release_checkout_seats', { p_event_id: EVENT_ID, p_holder_key: KEY })
  })
})
