import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  supabaseAdmin: vi.fn(),
  sendRequest: vi.fn(),
}))

vi.mock('@/lib/rateLimit', () => ({
  getClientIp: () => '127.0.0.1',
  rateLimit: () => ({ allowed: true }),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: mocks.createClient,
  supabaseAdmin: mocks.supabaseAdmin,
}))
vi.mock('@/lib/email', () => ({ sendPopupSubscribeConfirmationRequestEmail: mocks.sendRequest }))

import { POST } from './route'
import { verifyPopupConfirmationToken } from '@/lib/subscriptions/popupConfirmationToken'

const PROMOTION_ID = '11111111-1111-4111-8111-111111111111'

/** Chainable query double: filters return the handle, awaiting it yields the result. */
function chain(result: unknown) {
  const handle: Record<string, unknown> = {}
  for (const name of ['select', 'eq', 'in', 'limit', 'insert']) {
    handle[name] = vi.fn(() => handle)
  }
  handle.single = vi.fn().mockResolvedValue(result)
  handle.then = (onFulfilled: (value: unknown) => unknown) => Promise.resolve(result).then(onFulfilled)
  return handle
}

function request() {
  return new NextRequest('http://localhost/api/promotions/popup-subscribe', {
    method: 'POST',
    body: JSON.stringify({ email: 'New@Example.com', first_name: 'New Runner', promotion_id: PROMOTION_ID }),
  })
}

describe('POST /api/promotions/popup-subscribe (double opt-in)', () => {
  let adminInsert: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.clearAllMocks()
    process.env.UNSUBSCRIBE_SECRET = 'test-secret'
    mocks.sendRequest.mockResolvedValue({ data: { id: 'm1' }, error: null })
    adminInsert = vi.fn()

    mocks.createClient.mockResolvedValue({
      from: (table: string) =>
        table === 'site_promotions'
          ? chain({ data: { id: PROMOTION_ID, type: 'popup', is_active: true }, error: null })
          : chain({ data: [{ id: 'list-1', slug: 'events-announcements' }], error: null }),
    })
    mocks.supabaseAdmin.mockReturnValue({
      auth: { admin: { listUsers: vi.fn().mockResolvedValue({ data: { users: [] }, error: null }) } },
      from: () => ({ ...chain({ data: [], error: null }), insert: adminInsert }),
    })
  })

  it('stores nothing and sends a confirmation link instead', async () => {
    const response = await POST(request())

    expect(response.status).toBe(202)
    expect(adminInsert).not.toHaveBeenCalled()
    expect(mocks.sendRequest).toHaveBeenCalledTimes(1)
    const { to, confirmUrl } = mocks.sendRequest.mock.calls[0][0] as { to: string; confirmUrl: string }
    expect(to).toBe('new@example.com')
    const token = confirmUrl.split('/newsletter/confirm/')[1]
    const checked = verifyPopupConfirmationToken(token)
    expect(checked.ok && checked.payload).toMatchObject({ email: 'new@example.com', promotionId: PROMOTION_ID })
  })

  it('reports a failure when the confirmation email cannot be sent', async () => {
    mocks.sendRequest.mockResolvedValue({ data: null, error: { message: 'boom' } })
    expect((await POST(request())).status).toBe(502)
  })

  it('does not email an address that already has an account', async () => {
    mocks.supabaseAdmin.mockReturnValue({
      auth: { admin: { listUsers: vi.fn().mockResolvedValue({ data: { users: [{ email: 'new@example.com' }] }, error: null }) } },
      from: () => chain({ data: [], error: null }),
    })
    const response = await POST(request())
    expect(response.status).toBe(409)
    expect(mocks.sendRequest).not.toHaveBeenCalled()
  })
})
