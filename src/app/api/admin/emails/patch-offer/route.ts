import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAdmin } from '@/lib/auth/requireAdmin'
import { supabaseCampaignLedger } from '@/lib/email/campaignLedger'
import { PATCH_CAMPAIGN_KEY, resolvePatchAudience, sendPatchCampaign, sendPatchTest } from '@/lib/email/patchCampaign'
import { PATCH_CAMPAIGN_SUBJECT } from '@/lib/email/patchCampaignContent'
import { isMarketingTransportConfigured } from '@/lib/email/transport'
import { withRequestLogging } from '@/lib/logging/adminRequestLogger'
import { isPatchOfferActive } from '@/lib/patchOffer'
import { captureException } from '@/lib/sentry'

export const runtime = 'nodejs'
// About a thousand addresses at 14 per second; a rerun resumes whatever the budget leaves.
export const maxDuration = 300

const sendSchema = z.object({ mode: z.enum(['self', 'send']) })

const serverError = (error: unknown) => {
  console.error('[admin patch mail] error', error)
  captureException(error instanceof Error ? error : new Error(String(error)), { context: 'admin_patch_mail' })
  return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
}

/** GET: state of the offer and progress of the campaign. Sends nothing. */
export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdmin(request)
    if (!auth.ok) return auth.response

    const [recipients, finished] = await Promise.all([
      resolvePatchAudience(),
      supabaseCampaignLedger.loadFinished(PATCH_CAMPAIGN_KEY),
    ])
    const alreadySent = recipients.filter((recipient) => finished.has(recipient.email.trim().toLowerCase())).length

    return NextResponse.json({
      success: true,
      active: isPatchOfferActive(),
      subject: PATCH_CAMPAIGN_SUBJECT,
      total: recipients.length,
      alreadySent,
      remaining: recipients.length - alreadySent,
    })
  } catch (error) {
    return serverError(error)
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
      return NextResponse.json({ error: 'Transport marketing SES non configuré.' }, { status: 500 })
    }
    const { mode } = parsed.data

    if (mode === 'self') {
      if (!user.email) return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })
      const result = await sendPatchTest(user.email)
      if (!result.ok) {
        return NextResponse.json(
          { error: `Échec envoi test: ${result.error.code} ${result.error.message}` },
          { status: 502 },
        )
      }
      return NextResponse.json({ success: true, mode, sent: 1, message: `Email de test envoyé à ${user.email}.` })
    }

    // The mail promises a patch: never send it once the offer is over.
    if (!isPatchOfferActive()) {
      return NextResponse.json({ error: "L'offre patch est terminée." }, { status: 409 })
    }

    const recipients = await resolvePatchAudience()
    if (recipients.length === 0) {
      return NextResponse.json({ error: 'Aucun destinataire trouvé.' }, { status: 400 })
    }

    const report = await sendPatchCampaign(recipients)
    if (report.aborted || report.failed > 0) {
      captureException(new Error(`[patch mail] ${report.failed} failed, aborted: ${report.aborted ?? 'no'}`), {
        context: 'admin_patch_mail',
        failures: report.failures.slice(0, 20),
      })
    }

    return NextResponse.json({
      success: report.failed === 0 && report.remaining === 0 && !report.aborted,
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
    return serverError(error)
  }
}

export const POST = withRequestLogging(handlePost, {
  actionType: 'Envoi campagne offre patch admin',
})
