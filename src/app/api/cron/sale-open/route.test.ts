import { beforeEach, describe, expect, it, vi } from 'vitest'

const { supabaseAdminMock, resolveAudienceMock, runCampaignMock, deliverMock } = vi.hoisted(() => ({
  supabaseAdminMock: vi.fn(),
  resolveAudienceMock: vi.fn(),
  runCampaignMock: vi.fn(),
  deliverMock: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({ supabaseAdmin: supabaseAdminMock }))
vi.mock('@/lib/email/audience', () => ({ resolveAudience: resolveAudienceMock }))
vi.mock('@/lib/email/campaign', () => ({ runCampaign: runCampaignMock }))
vi.mock('@/lib/email/transport', () => ({
  deliverMarketingMail: deliverMock,
  getMarketingTransportName: () => 'ses',
  isMarketingTransportConfigured: () => true,
}))
vi.mock('@/lib/sentry', () => ({ captureException: vi.fn() }))

import { GET } from './route'

const EVENT_ROW = {
  id: 'evt-1',
  slug: 'ultra-arena-2027',
  title: 'Overbound - Backyard à obstacles 2027',
  date: '2027-04-24T06:00:00Z',
  location: 'SQY',
  status: 'on_sale',
  sales_start: '2026-12-01T06:00:00Z',
  tshirt_offer_quota: 60,
}

/** Events read returns `row`; the registrations count (T-shirt offer) returns `registered`. */
function mockDatabase(row: typeof EVENT_ROW | null, registered = 0, warnedEmails: string[] = []) {
  const events: Record<string, unknown> = {}
  for (const method of ['select', 'in', 'not', 'lte', 'order', 'limit']) events[method] = () => events
  events.maybeSingle = async () => ({ data: row, error: null })

  const registrations: Record<string, unknown> = {}
  for (const method of ['select', 'eq', 'is']) registrations[method] = () => registrations
  registrations.limit = async () => ({ count: registered, error: null })

  const notifications: Record<string, unknown> = {}
  for (const method of ['select', 'eq', 'order']) notifications[method] = () => notifications
  notifications.range = async () => ({ data: warnedEmails.map((email) => ({ email })), error: null })

  supabaseAdminMock.mockReturnValue({
    from: (table: string) =>
      table === 'events' ? events : table === 'event_opening_notifications' ? notifications : registrations,
  })
}

const call = (url = 'https://x.test/api/cron/sale-open', secret: string | null = 'secret') =>
  GET(new Request(url, { headers: secret ? { authorization: `Bearer ${secret}` } : {} }) as never)

describe('GET /api/cron/sale-open', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-01T06:05:00Z'))
    process.env.CRON_SECRET = 'secret'
    process.env.UNSUBSCRIBE_SECRET = 'test-secret'
    process.env.NEXT_PUBLIC_SITE_URL = 'https://overbound-race.com'
  })

  it('rejects a caller without the cron secret', async () => {
    const response = await call(undefined, 'wrong')

    expect(response.status).toBe(401)
    expect(runCampaignMock).not.toHaveBeenCalled()
  })

  it('does nothing when no event has just opened', async () => {
    mockDatabase(null)

    expect(await (await call()).json()).toEqual({ ok: true, skipped: 'no_event_due' })
    expect(runCampaignMock).not.toHaveBeenCalled()
  })

  it('does nothing before the opening instant', async () => {
    vi.setSystemTime(new Date('2026-12-01T05:59:00Z'))
    mockDatabase(EVENT_ROW)

    expect(await (await call()).json()).toEqual({ ok: true, skipped: 'no_event_due' })
    expect(runCampaignMock).not.toHaveBeenCalled()
  })

  it('runs one campaign keyed on the event for the events-announcements audience', async () => {
    mockDatabase(EVENT_ROW)
    resolveAudienceMock.mockResolvedValue([{ email: 'a@example.com' }, { email: 'b@example.com' }])
    runCampaignMock.mockResolvedValue({
      total: 2, sent: 2, failed: 0, alreadyDone: 0, suppressed: 0, remaining: 0, ledgerErrors: 0, aborted: null, failures: [],
    })

    const body = await (await call()).json()

    expect(resolveAudienceMock).toHaveBeenCalledWith({ listSlugs: ['events-announcements'] })
    expect(runCampaignMock).toHaveBeenCalledWith(
      expect.objectContaining({ campaignKey: 'sale-open:evt-1', provider: 'ses' }),
    )
    expect(body).toMatchObject({ ok: true, mode: 'send', sent: 2, remaining: 0 })
  })

  it('skips addresses that get the transactional opening mail, whatever the letter case', async () => {
    mockDatabase(EVENT_ROW, 0, ['A@Example.com'])
    resolveAudienceMock.mockResolvedValue([{ email: 'a@example.com' }, { email: 'b@example.com' }])
    runCampaignMock.mockResolvedValue({
      total: 1, sent: 1, failed: 0, alreadyDone: 0, suppressed: 0, remaining: 0, ledgerErrors: 0, aborted: null, failures: [],
    })

    const body = await (await call()).json()

    expect(runCampaignMock).toHaveBeenCalledWith(
      expect.objectContaining({ recipients: [{ email: 'b@example.com' }] }),
    )
    expect(body).toMatchObject({ skippedForOpeningMail: 1 })
  })

  it('counts the dedupe on dry run', async () => {
    mockDatabase(EVENT_ROW, 0, ['a@example.com'])
    resolveAudienceMock.mockResolvedValue([{ email: 'a@example.com' }, { email: 'b@example.com' }])

    const body = await (await call('https://x.test/api/cron/sale-open?dry_run=1')).json()

    expect(body).toMatchObject({ total: 1, skippedForOpeningMail: 1 })
  })

  it('reports a partial run as not ok so the second cron entry is known to matter', async () => {
    mockDatabase(EVENT_ROW)
    resolveAudienceMock.mockResolvedValue([{ email: 'a@example.com' }])
    runCampaignMock.mockResolvedValue({
      total: 1, sent: 0, failed: 1, alreadyDone: 0, suppressed: 0, remaining: 0, ledgerErrors: 0, aborted: 'THROWN: boom',
      failures: [{ email: 'a@example.com', error: 'THROWN: boom' }],
    })

    expect(await (await call()).json()).toMatchObject({ ok: false, failed: 1, aborted: 'THROWN: boom' })
  })

  it('counts the audience on dry run without sending', async () => {
    mockDatabase(EVENT_ROW)
    resolveAudienceMock.mockResolvedValue([{ email: 'a@example.com' }])

    const body = await (await call('https://x.test/api/cron/sale-open?dry_run=1')).json()

    expect(body).toMatchObject({ ok: true, mode: 'dry_run', total: 1, subject: "La billetterie est ouverte, let's go !" })
    expect(runCampaignMock).not.toHaveBeenCalled()
    expect(deliverMock).not.toHaveBeenCalled()
  })

  it('sends a marked test mail before the opening, to the given address only', async () => {
    vi.setSystemTime(new Date('2026-11-30T20:00:00Z'))
    mockDatabase({ ...EVENT_ROW, status: 'announced' })
    deliverMock.mockResolvedValue({ ok: true, messageId: 'm1' })

    const body = await (await call('https://x.test/api/cron/sale-open?test=me@example.com')).json()

    expect(body).toMatchObject({ ok: true, mode: 'test', sent: 1 })
    expect(deliverMock).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'me@example.com', subject: "[TEST] La billetterie est ouverte, let's go !" }),
    )
    expect(resolveAudienceMock).not.toHaveBeenCalled()
    expect(runCampaignMock).not.toHaveBeenCalled()
  })

  it('refuses a malformed test address', async () => {
    mockDatabase(EVENT_ROW)

    expect((await call('https://x.test/api/cron/sale-open?test=not-an-email')).status).toBe(400)
    expect(deliverMock).not.toHaveBeenCalled()
  })
})
