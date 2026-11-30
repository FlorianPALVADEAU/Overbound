import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import {
  getMarketingTransportName,
  isMarketingTransportConfigured,
} from '@/lib/email/transport'
import { isSaleOpenDue, SALE_OPEN_SUBJECT } from '@/lib/email/saleOpen'
import {
  loadSaleOpenEvent,
  resolveSaleOpenAudience,
  sendSaleOpenCampaign,
  sendSaleOpenTest,
} from '@/lib/email/saleOpenCampaign'
import { captureException } from '@/lib/sentry'

export const runtime = 'nodejs'
// About a thousand addresses at 14 per second; a second cron entry resumes whatever the budget leaves.
export const maxDuration = 300

const testAddressSchema = z.string().email()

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

    const event = await loadSaleOpenEvent(now, { includeUpcoming: testAddress !== null })
    // A test mail previews the mail before the opening; every other mode waits for the opening.
    if (!event || (testAddress === null && !isSaleOpenDue(event, now))) {
      return NextResponse.json({ ok: true, skipped: 'no_event_due' })
    }

    if (testAddress !== null) {
      const parsed = testAddressSchema.safeParse(testAddress)
      if (!parsed.success) {
        return NextResponse.json({ ok: false, error: 'invalid_test_address' }, { status: 400 })
      }
      const result = await sendSaleOpenTest(event, parsed.data, now)
      if (!result.ok) {
        return NextResponse.json({ ok: false, error: `${result.error.code}: ${result.error.message}` }, { status: 502 })
      }
      return NextResponse.json({ ok: true, mode: 'test', sent: 1 })
    }

    const audience = await resolveSaleOpenAudience(event)

    if (searchParams.get('dry_run') === '1') {
      return NextResponse.json({
        ok: true,
        mode: 'dry_run',
        subject: SALE_OPEN_SUBJECT,
        total: audience.recipients.length,
        skippedForOpeningMail: audience.skippedForOpeningMail,
      })
    }

    const report = await sendSaleOpenCampaign(event, audience, now)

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
      skippedForOpeningMail: audience.skippedForOpeningMail,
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
