import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { NextRequest, NextResponse } from 'next/server'
import { cspHashSource, serializeForInlineScript } from '@/lib/security/inlineScript'

type PopupMessage = { type: 'oauth-success' | 'oauth-error'; error?: string }

// Provider error text is attacker-controlled (it comes from the query string):
// it is never reflected, the opener shows a fixed message. Pentest CAND-04.
const PROVIDER_ERROR_MESSAGE = 'Connexion Google impossible. Réessaie.'
const MISSING_CODE_MESSAGE = "Code d'authentification manquant"
const EXCHANGE_ERROR_MESSAGE = 'La connexion a expiré. Réessaie.'

const popupScript = (message: PopupMessage) => `
  if (window.opener) {
    window.opener.postMessage(${serializeForInlineScript(message)}, window.location.origin);
  }
  window.close();
`

const htmlResponse = (message: PopupMessage) => {
  const script = popupScript(message)
  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8" /><title>Connexion...</title></head>
<body>
<script>${script}</script>
<p>Connexion en cours, cette fenêtre va se fermer automatiquement...</p>
</body></html>`
  return new NextResponse(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': `default-src 'none'; script-src ${cspHashSource(script)}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'no-store',
    },
  })
}

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url)

  const code = requestUrl.searchParams.get('code')
  const error = requestUrl.searchParams.get('error')

  if (error) {
    return htmlResponse({ type: 'oauth-error', error: PROVIDER_ERROR_MESSAGE })
  }

  if (!code) {
    return htmlResponse({ type: 'oauth-error', error: MISSING_CODE_MESSAGE })
  }

  const cookiesToForward: Array<{ name: string; value: string; options: CookieOptions }> = []

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(
          cookies: Array<{ name: string; value: string; options: CookieOptions }>,
        ) {
          cookies.forEach(({ name, value, options }) => {
            request.cookies.set(name, value)
            cookiesToForward.push({ name, value, options })
          })
        },
      },
    },
  )

  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code)

  if (exchangeError) {
    console.warn('[auth popup] code exchange failed', exchangeError.message)
    return htmlResponse({ type: 'oauth-error', error: EXCHANGE_ERROR_MESSAGE })
  }

  const response = htmlResponse({ type: 'oauth-success' })
  cookiesToForward.forEach(({ name, value, options }) => {
    response.cookies.set(name, value, options)
  })
  return response
}

export const dynamic = 'force-dynamic'
