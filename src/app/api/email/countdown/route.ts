import { NextResponse, type NextRequest } from 'next/server'
import { z } from 'zod'
import { supabaseAdmin } from '@/lib/supabase/server'
import { renderCountdownGif } from '@/lib/email/countdownGif'
import { loadCountdownGlyphs } from '@/lib/email/countdownGlyphs'
import { PATCH_OFFER_END_MS } from '@/lib/patchOffer'

export const runtime = 'nodejs'
export const maxDuration = 15

const querySchema = z.union([
  z.object({ offer: z.literal('patch') }),
  z.object({ event: z.string().regex(/^[a-z0-9-]{1,80}$/) }),
])

/**
 * Countdown banner of marketing mails: GIF counting down to the event's `sales_start`, or to the end of
 * the patch offer (`?offer=patch`). The target never comes from the URL, so the only URLs that render are
 * known targets and the CDN copy (20 s) absorbs the opens. Mail clients that pre-load images (Apple Mail privacy
 * protection) show the time left at delivery.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const parsed = querySchema.safeParse({
    offer: searchParams.get('offer') ?? undefined,
    event: searchParams.get('event') ?? undefined,
  })
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_event' }, { status: 400 })
  }
  if ('offer' in parsed.data) return gifResponse(PATCH_OFFER_END_MS)

  const { data, error } = await supabaseAdmin()
    .from('events')
    .select('sales_start')
    .eq('slug', parsed.data.event)
    .maybeSingle()

  if (error) {
    console.error('[countdown gif] event read failed', error)
    return NextResponse.json({ error: 'server_error' }, { status: 500 })
  }
  if (!data?.sales_start) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }

  const target = new Date(data.sales_start).getTime()
  if (Number.isNaN(target)) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }
  return gifResponse(target)
}

async function gifResponse(target: number) {
  try {
    const gif = await renderCountdownGif(await loadCountdownGlyphs(), target, Date.now())
    return new Response(new Uint8Array(gif), {
      headers: {
        'Content-Type': 'image/gif',
        'Cache-Control': 'public, max-age=0, s-maxage=20',
      },
    })
  } catch (renderError) {
    console.error('[countdown gif] render failed', renderError)
    return NextResponse.json({ error: 'server_error' }, { status: 500 })
  }
}
