import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import { supabaseAdmin } from '@/lib/supabase/server'
import SaleOpenEmail from '@/emails/SaleOpenEmail'
import { renderEmail } from '@/lib/email/render'
import { getEmailAssetsBaseUrl } from '@/lib/email/config'
import { resolveAudience } from '@/lib/email/audience'
import { runCampaign, type CampaignRecipient } from '@/lib/email/campaign'
import {
  deliverMarketingMail,
  getMarketingTransportName,
  isMarketingTransportConfigured,
} from '@/lib/email/transport'
import { generateMarketingUnsubscribeUrl } from '@/lib/email/unsubscribe'
import {
  buildSaleOpenContent,
  isSaleOpenDue,
  saleOpenCampaignKey,
  type SaleOpenEvent,
} from '@/lib/email/saleOpen'
import { loadTshirtOffer } from '@/lib/tshirtOfferServer'
import { captureException } from '@/lib/sentry'

export const runtime = 'nodejs'
// About a thousand addresses at 14 per second; a second cron entry resumes whatever the budget leaves.
export const maxDuration = 300

const SEND_BUDGET_MS = 240_000
const AUDIENCE_LIST_SLUGS = ['events-announcements']

const testAddressSchema = z.string().email()

/** The event whose sales opened last. A test mail also accepts an event that is not open yet, to preview the mail. */
async function loadEventJustOpened(now: Date, { includeUpcoming }: { includeUpcoming: boolean }): Promise<SaleOpenEvent | null> {
  const query = supabaseAdmin()
    .from('events')
    .select(
      'id, slug, title, date, location, status, sales_start, tshirt_offer_quota',
    )
    .in('status', ['announced', 'on_sale'])
    .not('sales_start', 'is', null)
  const { data, error } = await (includeUpcoming ? query : query.lte('sales_start', now.toISOString()))
    .order('sales_start', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) {
    throw new Error(`[sale open] event read failed: ${error.message}`)
  }
  return (data as SaleOpenEvent | null) ?? null
}

const NOTIFICATIONS_PAGE_SIZE = 1000

/**
 * Addresses that asked to be warned for this event. They get the transactional opening mail when the event
 * flips to on sale (notifyEventOpening), so the marketing mail skips them: nobody receives both.
 */
async function loadOpeningNotificationEmails(eventId: string): Promise<Set<string>> {
  const emails = new Set<string>()
  for (let from = 0; ; from += NOTIFICATIONS_PAGE_SIZE) {
    const { data, error } = await supabaseAdmin()
      .from('event_opening_notifications')
      .select('email')
      .eq('event_id', eventId)
      .order('id')
      .range(from, from + NOTIFICATIONS_PAGE_SIZE - 1)
    if (error) {
      throw new Error(`[sale open] opening notifications read failed: ${error.message}`)
    }
    const page = (data ?? []) as Array<{ email: string | null }>
    for (const row of page) {
      if (row.email) emails.add(row.email.trim().toLowerCase())
    }
    if (page.length < NOTIFICATIONS_PAGE_SIZE) return emails
  }
}

/**
 * Mail announcing that ticket sales are open, to the marketing audience.
 * Scheduled by vercel.json just after the opening; `?dry_run=1` counts the audience, `?test=<email>` sends one
 * mail to that address. Same event, same campaign key: running it again resumes, it never mails an address twice.
 */
export async function GET(request: NextRequest) {
  const secret = request.headers.get('authorization')?.replace('Bearer ', '')
  if (!secret || secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 })
  }

  if (!isMarketingTransportConfigured()) {
    return NextResponse.json(
      { ok: false, error: `marketing transport "${getMarketingTransportName()}" is not configured` },
      { status: 500 },
    )
  }

  try {
    const now = new Date()
    const { searchParams } = new URL(request.url)
    const testAddress = searchParams.get('test')

    const event = await loadEventJustOpened(now, { includeUpcoming: testAddress !== null })
    // A test mail previews the mail before the opening; every other mode waits for the opening.
    if (!event || (testAddress === null && !isSaleOpenDue(event, now))) {
      return NextResponse.json({ ok: true, skipped: 'no_event_due' })
    }

    const tshirtOffer = await loadTshirtOffer(supabaseAdmin(), event)
    const content = buildSaleOpenContent(event, tshirtOffer, getEmailAssetsBaseUrl(), now)
    const buildMessage = async (recipient: CampaignRecipient, subject = content.subject) => {
      const unsubscribeUrl = generateMarketingUnsubscribeUrl({ email: recipient.email, userId: recipient.userId })
      const html = await renderEmail(SaleOpenEmail({ firstName: recipient.firstName, content, unsubscribeUrl }))
      return { to: recipient.email, subject, html, unsubscribeUrl }
    }

    if (testAddress !== null) {
      const parsed = testAddressSchema.safeParse(testAddress)
      if (!parsed.success) {
        return NextResponse.json({ ok: false, error: 'invalid_test_address' }, { status: 400 })
      }
      const result = await deliverMarketingMail(await buildMessage({ email: parsed.data }, `[TEST] ${content.subject}`))
      if (!result.ok) {
        return NextResponse.json({ ok: false, error: `${result.error.code}: ${result.error.message}` }, { status: 502 })
      }
      return NextResponse.json({ ok: true, mode: 'test', sent: 1 })
    }

    const fullAudience = await resolveAudience({ listSlugs: AUDIENCE_LIST_SLUGS })
    const alreadyWarned = await loadOpeningNotificationEmails(event.id)
    const audience = fullAudience.filter((recipient) => !alreadyWarned.has(recipient.email.trim().toLowerCase()))
    const skippedForOpeningMail = fullAudience.length - audience.length

    if (searchParams.get('dry_run') === '1') {
      return NextResponse.json({
        ok: true,
        mode: 'dry_run',
        subject: content.subject,
        total: audience.length,
        skippedForOpeningMail,
      })
    }

    const report = await runCampaign({
      campaignKey: saleOpenCampaignKey(event),
      provider: getMarketingTransportName(),
      recipients: audience,
      budgetMs: SEND_BUDGET_MS,
      send: async (recipient) => deliverMarketingMail(await buildMessage(recipient)),
    })

    if (report.aborted || report.failed > 0) {
      captureException(new Error(`[sale open] ${report.failed} failed, aborted: ${report.aborted ?? 'no'}`), {
        context: 'sale_open',
        eventId: event.id,
        failures: report.failures.slice(0, 20),
      })
    }

    return NextResponse.json({
      ok: report.failed === 0 && !report.aborted,
      mode: 'send',
      skippedForOpeningMail,
      total: report.total,
      sent: report.sent,
      failed: report.failed,
      alreadyDone: report.alreadyDone,
      suppressed: report.suppressed,
      remaining: report.remaining,
      aborted: report.aborted,
      ledgerErrors: report.ledgerErrors,
      failures: report.failures.slice(0, 20),
    })
  } catch (error) {
    console.error('[sale open] failed', error)
    captureException(error instanceof Error ? error : new Error(String(error)), { context: 'sale_open' })
    return NextResponse.json({ ok: false, error: 'server_error' }, { status: 500 })
  }
}
