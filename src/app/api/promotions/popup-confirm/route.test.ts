import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({ confirm: vi.fn(), sendWelcome: vi.fn() }))

vi.mock('@/lib/rateLimit', () => ({ getClientIp: () => '127.0.0.1', rateLimit: () => ({ allowed: true }) }))
vi.mock('@/lib/supabase/server', () => ({ supabaseAdmin: () => ({}) }))
vi.mock('@/lib/subscriptions/confirmPopupSubscription', () => ({ confirmPopupSubscription: mocks.confirm }))
vi.mock('@/lib/email', () => ({ sendPopupSubscribeConfirmationEmail: mocks.sendWelcome }))

import { POST } from './route'
import { createPopupConfirmationToken, POPUP_CONFIRMATION_TTL_MS } from '@/lib/subscriptions/popupConfirmationToken'

const DATA = { email: 'runner@example.com', firstName: 'Alex', promotionId: '11111111-1111-4111-8111-111111111111' }
const post = (token: string) =>
  POST(new NextRequest('http://localhost/api/promotions/popup-confirm', { method: 'POST', body: JSON.stringify({ token }) }))

describe('POST /api/promotions/popup-confirm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.UNSUBSCRIBE_SECRET = 'test-secret'
    mocks.confirm.mockResolvedValue({ listsCount: 2, created: 2 })
    mocks.sendWelcome.mockResolvedValue({ data: { id: 'm' }, error: null })
  })

  it('subscribes and sends the welcome email on the first valid click', async () => {
    const response = await post(createPopupConfirmationToken(DATA))
    expect(response.status).toBe(200)
    expect(mocks.confirm).toHaveBeenCalledWith(expect.anything(), DATA)
    expect(mocks.sendWelcome).toHaveBeenCalledTimes(1)
  })

  it('does not send the welcome email again when the address was already subscribed', async () => {
    mocks.confirm.mockResolvedValue({ listsCount: 2, created: 0 })
    expect((await post(createPopupConfirmationToken(DATA))).status).toBe(200)
    expect(mocks.sendWelcome).not.toHaveBeenCalled()
  })

  it('refuses a forged token and subscribes nobody', async () => {
    expect((await post('abc.def')).status).toBe(400)
    expect(mocks.confirm).not.toHaveBeenCalled()
  })

  it('refuses an expired link with 410', async () => {
    const old = createPopupConfirmationToken(DATA, Date.now() - POPUP_CONFIRMATION_TTL_MS - 1000)
    expect((await post(old)).status).toBe(410)
    expect(mocks.confirm).not.toHaveBeenCalled()
  })
})
