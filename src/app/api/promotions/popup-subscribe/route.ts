import { NextRequest, NextResponse } from 'next/server'
import { getClientIp, rateLimit } from '@/lib/rateLimit'
import { createClient, supabaseAdmin } from '@/lib/supabase/server'
import { z } from 'zod'
import { selectPopupConsentLists } from '@/lib/subscriptions/popupConsent'
import { sendPopupSubscribeConfirmationRequestEmail } from '@/lib/email'
import { createPopupConfirmationToken } from '@/lib/subscriptions/popupConfirmationToken'

const subscribeSchema = z.object({
  email: z.string().trim().min(1, "L'adresse email est requise").email('Email invalide'),
  first_name: z.string().trim().min(1, 'Le prénom est requis'),
  promotion_id: z.string().uuid('ID de promotion invalide'),
  website: z.string().optional(),
  elapsed_ms: z.number().int().nonnegative().nullable().optional(),
})

const findAuthUserByEmail = async (
  admin: ReturnType<typeof supabaseAdmin>,
  email: string,
) => {
  const normalizedEmail = email.toLowerCase().trim()
  let page = 1
  const perPage = 200

  while (true) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage })
    if (error) {
      throw error
    }

    const users = data.users ?? []
    const match = users.find((candidate) => candidate.email?.toLowerCase() === normalizedEmail)
    if (match) {
      return match
    }

    if (users.length < perPage) {
      return null
    }

    page += 1
  }
}

/**
 * POST /api/promotions/popup-subscribe
 * Subscribe an email to all marketing lists via popup promotion
 */
export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request)
    const limiter = rateLimit(`popup-subscribe:${ip}`, 5, 60_000)
    if (!limiter.allowed) {
      return NextResponse.json({ error: 'Trop de requêtes' }, { status: 429 })
    }
    const body: unknown = await request.json().catch(() => null)
    const validatedData = subscribeSchema.parse(body)
    const honeypotValue = validatedData.website?.trim()
    if (honeypotValue) {
      return NextResponse.json({ success: true, message: 'Inscription prise en compte.' }, { status: 201 })
    }
    if ((validatedData.elapsed_ms ?? 0) > 0 && (validatedData.elapsed_ms ?? 0) < 1500) {
      return NextResponse.json({ error: 'Requête rejetée.' }, { status: 400 })
    }

    const supabase = await createClient()

    // Normaliser l'email
    const email = validatedData.email.toLowerCase().trim()
    const firstName = validatedData.first_name.trim()

    // Si un compte existe déjà avec cet email, ne rien enregistrer et inviter à se connecter.
    const admin = supabaseAdmin()
    const existingUser = await findAuthUserByEmail(admin, email)
    if (existingUser) {
      return NextResponse.json(
        {
          error: 'Cette adresse email est déjà associée à un compte.',
          code: 'EMAIL_ALREADY_REGISTERED',
          redirect_to: '/auth/login',
        },
        { status: 409 }
      )
    }

    const { data: existingDatabaseSubscription } = await admin
      .from('list_subscriptions')
      .select('id')
      .eq('email', email)
      .limit(1)

    if ((existingDatabaseSubscription?.length ?? 0) > 0) {
      return NextResponse.json(
        {
          error: 'Cette adresse existe déjà dans notre base. Prochaine étape: crée ton compte.',
          code: 'EMAIL_ALREADY_IN_DATABASE',
          redirect_to: '/auth/register',
        },
        { status: 409 }
      )
    }

    // Vérifier que la promotion existe et est active
    const { data: promotion, error: promoError } = await supabase
      .from('site_promotions')
      .select('id, type, is_active')
      .eq('id', validatedData.promotion_id)
      .eq('type', 'popup')
      .eq('is_active', true)
      .single()

    if (promoError || !promotion) {
      return NextResponse.json(
        { error: 'Promotion introuvable ou inactive' },
        { status: 404 }
      )
    }

    // Double opt-in: nothing is stored here. The address only becomes a subscriber when its
    // owner clicks the link of the confirmation email (/api/promotions/popup-confirm).
    const { data: allLists, error: listsError } = await supabase
      .from('distribution_lists')
      .select('id, slug')
      .eq('active', true)
    if (listsError || selectPopupConsentLists(allLists ?? []).length === 0) {
      console.error('Error fetching marketing lists:', listsError)
      return NextResponse.json({ error: 'Erreur lors de la récupération des listes' }, { status: 500 })
    }

    const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://overbound-race.com'
    const token = createPopupConfirmationToken({ email, firstName, promotionId: validatedData.promotion_id })
    const sent = await sendPopupSubscribeConfirmationRequestEmail({
      to: email,
      firstName,
      confirmUrl: `${baseUrl}/newsletter/confirm/${token}`,
    })
    if (sent.error) {
      console.error('Error sending popup confirmation request:', sent.error)
      return NextResponse.json({ error: "Impossible d'envoyer l'email de confirmation." }, { status: 502 })
    }

    return NextResponse.json(
      { success: true, confirmation_required: true, message: 'Un email de confirmation vient de partir.' },
      { status: 202 },
    )
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Données invalides', details: error.issues },
        { status: 400 }
      )
    }

    console.error('Popup subscribe error:', error)
    return NextResponse.json(
      { error: 'Erreur serveur' },
      { status: 500 }
    )
  }
}
