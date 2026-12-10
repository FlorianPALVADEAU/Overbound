/**
 * Headers sent on every response (next.config.ts). Only directives that cannot break a
 * third-party script are enforced: GTM, Meta Pixel, Stripe and Google sign-in load scripts and
 * frames from hosts that change without notice, so `script-src` and `frame-src` stay open.
 * See ADR-0008.
 */
export const SECURITY_HEADERS: ReadonlyArray<{ key: string; value: string }> = [
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), browsing-topics=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
]

/**
 * Baseline CSP. Not sent on routes that set their own, stricter policy: Next.js keeps only one
 * Content-Security-Policy header, and the config value would replace the route's script hash.
 */
export const BASELINE_CSP = { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" }

/** Routes that send their own Content-Security-Policy (see src/app/auth/callback/popup/route.ts). */
export const ROUTES_WITH_OWN_CSP = ['/auth/callback/popup']

/** next.config.ts `headers()` source matching every path except ROUTES_WITH_OWN_CSP. */
export const BASELINE_CSP_SOURCE = `/((?!(?:${ROUTES_WITH_OWN_CSP.map((route) => route.slice(1)).join('|')})$).*)`
