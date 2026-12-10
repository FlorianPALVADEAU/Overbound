import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServer } from '@/lib/supabase/server'
import { captureException } from '@/lib/sentry'
import { getClientIp, rateLimit } from '@/lib/rateLimit'
import { z } from 'zod'

export const runtime = 'nodejs'

const ratingSchema = z.object({
  userId: z.string().uuid(),
  eventId: z.string().uuid(),
  rating: z.number().int().min(1).max(10),
})

export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request)
    const limiter = rateLimit(`feedback:${ip}`, 10, 60_000)
    if (!limiter.allowed) {
      return NextResponse.json({ error: 'Trop de requêtes.' }, { status: 429 })
    }
    const supabase = await createSupabaseServer()

    const parsed = ratingSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: 'Requête invalide.' }, { status: 400 })
    }
    const { userId, eventId, rating } = parsed.data

    // The rating belongs to the signed-in account: a user id in the body proves nothing.
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Connecte-toi pour donner ton avis.' }, { status: 401 })
    }
    if (user.id !== userId) {
      return NextResponse.json({ error: 'Cet avis ne correspond pas à ton compte.' }, { status: 403 })
    }

    // Check if the rating already exists for this user and event
    const { data: existingRating, error: fetchError } = await supabase
      .from('event_ratings')
      .select('id')
      .eq('user_id', userId)
      .eq('event_id', eventId)
      .single()

    if (fetchError && fetchError.code !== 'PGRST116') {
      // PGRST116 is "not found" error, which is expected if no rating exists yet
      console.error('[feedback/rating] Error checking existing rating:', fetchError)
      throw fetchError
    }

    // If rating exists, update it; otherwise, insert a new one
    if (existingRating) {
      const { error: updateError } = await supabase
        .from('event_ratings')
        .update({
          rating,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existingRating.id)

      if (updateError) {
        console.error('[feedback/rating] Error updating rating:', updateError)
        throw updateError
      }
    } else {
      const { error: insertError } = await supabase
        .from('event_ratings')
        .insert({
          user_id: userId,
          event_id: eventId,
          rating,
          created_at: new Date().toISOString(),
        })

      if (insertError) {
        console.error('[feedback/rating] Error inserting rating:', insertError)
        throw insertError
      }
    }

    // TODO: Optional Trustpilot integration
    // If rating is 9 or 10, we could trigger a Trustpilot review invitation
    // await sendTrustpilotInvitation({ userId, eventId, rating })

    return NextResponse.json({
      success: true,
      message: 'Merci pour ton avis !'
    })

  } catch (error) {
    console.error('[feedback/rating] Failed to save rating:', error)

    captureException(error as Error, {
      route: '/api/feedback/rating',
      method: 'POST',
    })

    return NextResponse.json(
      { error: 'Une erreur est survenue lors de l\'enregistrement de ton avis.' },
      { status: 500 }
    )
  }
}
