import { NextResponse } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  loadEvent: vi.fn(),
  resolveAudience: vi.fn(),
  sendCampaign: vi.fn(),
  sendTest: vi.fn(),
  loadFinished: vi.fn(),
}))

vi.mock('@/lib/auth/requireAdmin', () => ({ requireAdmin: mocks.requireAdmin }))
vi.mock('@/lib/logging/adminRequestLogger', () => ({ withRequestLogging: (handler: unknown) => handler }))
vi.mock('@/lib/sentry', () => ({ captureException: vi.fn() }))
vi.mock('@/lib/email/campaignLedger', () => ({ supabaseCampaignLedger: { loadFinished: mocks.loadFinished } }))
vi.mock('@/lib/email/transport', () => ({
  getMarketingTransportName: () => 'ses',
  isMarketingTransportConfigured: () => true,
}))
vi.mock('@/lib/email/saleOpenCampaign', () => ({
  loadSaleOpenEvent: mocks.loadEvent,
  resolveSaleOpenAudience: mocks.resolveAudience,
  sendSaleOpenCampaign: mocks.sendCampaign,
  sendSaleOpenTest: mocks.sendTest,
}))

import { GET, POST } from './route'

const EVENT = {
  id: 'evt-1',
  slug: 'ultra-arena-2027',
  title: 'Overbound 2027',
  date: '2027-04-24T06:00:00Z',
  location: 'SQY',
  status: 'on_sale',
  sales_start: '2026-12-01T06:00:00Z',
  tshirt_offer_quota: null,
}
const AUDIENCE = {
  recipients: [{ email: 'a@x.test' }, { email: 'b@x.test' }, { email: 'c@x.test' }],
  skippedForOpeningMail: 2,
}

const post = (body: unknown) =>
  POST(new Request('https://x.test/api/admin/emails/sale-open', { method: 'POST', body: JSON.stringify(body) }) as never)

describe('admin sale-open mail', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-01T06:30:00Z'))
    mocks.requireAdmin.mockResolvedValue({ ok: true, user: { id: 'u1', email: 'admin@x.test' } })
    mocks.loadEvent.mockResolvedValue(EVENT)
    mocks.resolveAudience.mockResolvedValue(AUDIENCE)
    mocks.loadFinished.mockResolvedValue(new Set(['a@x.test']))
  })

  it('refuses a non-admin', async () => {
    mocks.requireAdmin.mockResolvedValue({
      ok: false,
      response: NextResponse.json({ error: 'Accès refusé' }, { status: 403 }),
    })

    expect((await post({ mode: 'send' })).status).toBe(403)
    expect(mocks.sendCampaign).not.toHaveBeenCalled()
  })

  it('previews the audience with the progress of the campaign', async () => {
    const body = await (await GET(new Request('https://x.test') as never)).json()

    expect(body).toMatchObject({ total: 3, alreadySent: 1, remaining: 2, skippedForOpeningMail: 2 })
    expect(body.event).toMatchObject({ opened: true })
  })

  it('sends the campaign once the sales are open', async () => {
    mocks.sendCampaign.mockResolvedValue({
      total: 3, sent: 2, failed: 0, remaining: 0, alreadyDone: 1, suppressed: 0, aborted: null, failures: [],
    })

    const body = await (await post({ mode: 'send' })).json()

    expect(body).toMatchObject({ success: true, sent: 2, remaining: 0 })
    expect(mocks.sendCampaign).toHaveBeenCalledOnce()
  })

  it('blocks the real send before the opening, but allows the test', async () => {
    vi.setSystemTime(new Date('2026-12-01T05:00:00Z'))
    mocks.sendTest.mockResolvedValue({ ok: true })

    expect((await post({ mode: 'send' })).status).toBe(409)
    expect(mocks.sendCampaign).not.toHaveBeenCalled()

    expect((await post({ mode: 'self' })).status).toBe(200)
    expect(mocks.sendTest).toHaveBeenCalledWith(EVENT, 'admin@x.test', expect.any(Date))
  })

  it('reports an incomplete run as not successful', async () => {
    mocks.sendCampaign.mockResolvedValue({
      total: 3, sent: 1, failed: 1, remaining: 1, alreadyDone: 0, suppressed: 0, aborted: null, failures: [],
    })

    expect(await (await post({ mode: 'send' })).json()).toMatchObject({ success: false, failed: 1, remaining: 1 })
  })

  it('rejects an unknown mode', async () => {
    expect((await post({ mode: 'nuke' })).status).toBe(400)
  })
})
