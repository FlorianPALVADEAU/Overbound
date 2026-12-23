import { NextResponse } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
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
  MARKETING_PROVIDER: 'ses',
  isMarketingTransportConfigured: () => true,
}))
vi.mock('@/lib/email/patchCampaign', () => ({
  PATCH_CAMPAIGN_KEY: 'patch-offer:noel-2026',
  resolvePatchAudience: mocks.resolveAudience,
  sendPatchCampaign: mocks.sendCampaign,
  sendPatchTest: mocks.sendTest,
}))

import { GET, POST } from './route'

const AUDIENCE = [{ email: 'a@x.test' }, { email: 'b@x.test' }, { email: 'c@x.test' }]

const post = (body: unknown) =>
  POST(new Request('https://x.test/api/admin/emails/patch-offer', { method: 'POST', body: JSON.stringify(body) }) as never)

describe('admin patch offer mail', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-24T12:00:00+01:00'))
    mocks.requireAdmin.mockResolvedValue({ ok: true, user: { id: 'u1', email: 'admin@x.test' } })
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

    expect(body).toMatchObject({ active: true, total: 3, alreadySent: 1, remaining: 2 })
  })

  it('sends the campaign while the offer runs', async () => {
    mocks.sendCampaign.mockResolvedValue({
      total: 3, sent: 2, failed: 0, remaining: 0, alreadyDone: 1, suppressed: 0, aborted: null, failures: [],
    })

    const body = await (await post({ mode: 'send' })).json()

    expect(body).toMatchObject({ success: true, sent: 2, remaining: 0 })
    expect(mocks.sendCampaign).toHaveBeenCalledOnce()
  })

  it('blocks the real send after the offer, but allows the test', async () => {
    vi.setSystemTime(new Date('2026-12-26T00:00:00+01:00'))
    mocks.sendTest.mockResolvedValue({ ok: true })

    expect((await post({ mode: 'send' })).status).toBe(409)
    expect(mocks.sendCampaign).not.toHaveBeenCalled()

    expect((await post({ mode: 'self' })).status).toBe(200)
    expect(mocks.sendTest).toHaveBeenCalledWith('admin@x.test')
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
