import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAdmin } from '@/lib/auth/requireAdmin'
import { supabaseCampaignLedger } from '@/lib/email/campaignLedger'
import {
  getMarketingTransportName,
  isMarketingTransportConfigured,
} from '@/lib/email/transport'
import { isSaleOpened, SALE_OPEN_SUBJECT, saleOpenCampaignKey } from '@/lib/email/saleOpen'
import {
  loadSaleOpenEvent,
  resolveSaleOpenAudience,
  sendSaleOpenCampaign,
  sendSaleOpenTest,
} from '@/lib/email/saleOpenCampaign'
import { withRequestLogging } from '@/lib/logging/adminRequestLogger'
import { captureException } from '@/lib/sentry'

export const runtime = 'nodejs'
// About a thousand addresses at 14 per second; a rerun resumes whatever the budget leaves.
export const maxDuration = 300

const sendSchema = z.object({ mode: z.enum(['self', 'send']) })

/** GET: event, state of the opening and progress of the campaign. Sends nothing. */
export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdmin(request)
    if (!auth.ok) return auth.response

    const now = new Date()
    const event = await loadSaleOpenEvent(now, { includeUpcoming: true })
    if (!event) {
      return NextResponse.json({ success: true, event: null })
    }

    const [audience, finished] = await Promise.all([
      resolveSaleOpenAudience(event),
      supabaseCampaignLedger.loadFinished(saleOpenCampaignKey(event)),
    ])
    const alreadySent = audience.recipients.filter((recipient) =>
      finished.has(recipient.email.trim().toLowerCase()),
    ).length

    return NextResponse.json({
      success: true,
      event: {
        title: event.title,
        salesStart: event.sales_start,
        opened: isSaleOpened(event, now),
      },
      subject: SALE_OPEN_SUBJECT,
      total: audience.recipients.length,
      skippedForOpeningMail: audience.skippedForOpeningMail,
      alreadySent,
      remaining: audience.recipients.length - alreadySent,
    })
  } catch (error) {
    console.error('[admin sale open] preview error', error)
    captureException(error instanceof Error ? error : new Error(String(error)), { context: 'admin_sale_open' })
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}

async function handlePost(request: NextRequest) {
  try {
    const auth = await requireAdmin(request)
    if (!auth.ok) return auth.response
    const { user } = auth

    const parsed = sendSchema.safeParse(await request.json().catch(() => ({})))
    if (!parsed.success) {
      return NextResponse.json({ error: 'Mode invalide.' }, { status: 400 })
    }

    if (!isMarketingTransportConfigured()) {
      return NextResponse.json(
        { error: `Transport marketing "${getMarketingTransportName()}" non configuré.` },
        { status: 500 },
      )
    }

    const now = new Date()
    const { mode } = parsed.data
    const event = await loadSaleOpenEvent(now, { includeUpcoming: true })
    if (!event) {
      return NextResponse.json({ error: 'Aucun événement avec une ouverture de billetterie.' }, { status: 404 })
    }

    if (mode === 'self') {
      if (!user.email) {
        return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })
      }
      const result = await sendSaleOpenTest(event, user.email, now)
      if (!result.ok) {
        return NextResponse.json(
          { error: `Échec envoi test: ${result.error.code} ${result.error.message}` },
          { status: 502 },
        )
      }
      return NextResponse.json({ success: true, mode, sent: 1, message: `Email de test envoyé à ${user.email}.` })
    }

    // The mail says "sales are open": never send it before they are.
    if (!isSaleOpened(event, now)) {
      return NextResponse.json({ error: "La billetterie n'est pas encore ouverte." }, { status: 409 })
    }

    const audience = await resolveSaleOpenAudience(event)
    if (audience.recipients.length === 0) {
      return NextResponse.json({ error: 'Aucun destinataire trouvé.' }, { status: 400 })
    }

    const report = await sendSaleOpenCampaign(event, audience, now)
    if (report.aborted || report.failed > 0) {
      captureException(new Error(`[sale open] ${report.failed} failed, aborted: ${report.aborted ?? 'no'}`), {
        context: 'admin_sale_open',
        eventId: event.id,
        failures: report.failures.slice(0, 20),
      })
    }

    const complete = report.failed === 0 && report.remaining === 0 && !report.aborted
    return NextResponse.json({
      success: complete,
      mode,
      total: report.total,
      sent: report.sent,
      failed: report.failed,
      remaining: report.remaining,
      alreadyDone: report.alreadyDone,
      suppressed: report.suppressed,
      aborted: report.aborted,
      failures: report.failures.slice(0, 20),
    })
  } catch (error) {
    console.error('[admin sale open] send error', error)
    captureException(error instanceof Error ? error : new Error(String(error)), { context: 'admin_sale_open' })
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}

export const POST = withRequestLogging(handlePost, {
  actionType: "Envoi campagne ouverture de billetterie admin",
})
