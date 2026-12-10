import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getClientIp, rateLimit } from '@/lib/rateLimit'
import { supabaseAdmin } from '@/lib/supabase/server'
import { sendPopupSubscribeConfirmationEmail } from '@/lib/email'
import { verifyPopupConfirmationToken } from '@/lib/subscriptions/popupConfirmationToken'
import { confirmPopupSubscription } from '@/lib/subscriptions/confirmPopupSubscription'

const bodySchema = z.object({ token: z.string().min(1).max(2000) })

/**
 * POST /api/promotions/popup-confirm
 * Second step of the popup double opt-in. POST on purpose: mail scanners and link previews
 * open every URL of an email with GET, and must not be able to subscribe anyone.
 */
export async function POST(request: NextRequest) {
  try {
    const limiter = rateLimit(`popup-confirm:${getClientIp(request)}`, 10, 60_000)
    if (!limiter.allowed) return NextResponse.json({ error: 'Trop de requêtes' }, { status: 429 })

    const parsed = bodySchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Lien invalide.' }, { status: 400 })

    const checked = verifyPopupConfirmationToken(parsed.data.token)
    if (!checked.ok) {
      return NextResponse.json(
        { error: checked.reason === 'EXPIRED' ? 'Ce lien a expiré. Inscris-toi à nouveau depuis le site.' : 'Lien invalide.' },
        { status: checked.reason === 'EXPIRED' ? 410 : 400 },
      )
    }

    const { email, firstName, promotionId } = checked.payload
    const { created } = await confirmPopupSubscription(supabaseAdmin(), { email, firstName, promotionId })

    // The welcome mail (with the code) goes out once, on the first confirmation only.
    if (created > 0) {
      const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://overbound-race.com'
      const sent = await sendPopupSubscribeConfirmationEmail({
        to: email,
        firstName,
        eventsUrl: `${baseUrl}/events`,
        blogUrl: `${baseUrl}/blog`,
      }).catch((error: unknown) => ({ error }))
      if (sent.error) console.error('Error sending popup welcome email:', sent.error)
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Popup confirm error:', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
