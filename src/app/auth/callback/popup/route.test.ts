import { describe, expect, it, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { GET } from './route'

const exchangeCodeForSessionMock = vi.fn()

vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn(() => ({
    auth: { exchangeCodeForSession: exchangeCodeForSessionMock },
  })),
}))

const XSS = '</script><script>alert(document.domain)</script>'

const popup = (query: string) =>
  GET(new NextRequest(`https://www.overbound-race.com/auth/callback/popup?${query}`))

describe('GET /auth/callback/popup (pentest CAND-04, reflected XSS)', () => {
  beforeEach(() => {
    exchangeCodeForSessionMock.mockReset()
    exchangeCodeForSessionMock.mockResolvedValue({ error: null })
  })

  it.each([
    `error=x&error_description=${encodeURIComponent(XSS)}`,
    `error=${encodeURIComponent(XSS)}`,
    `error=x&error_description=${encodeURIComponent('\u2028</ScRiPt ><svg onload=alert(1)>')}`,
  ])('never reflects the provider error into the page (%s)', async (query) => {
    const response = await popup(query)
    const html = await response.text()

    expect(html.match(/<script>/g)).toHaveLength(1)
    expect(html.toLowerCase()).not.toContain('alert(')
    expect(html).not.toContain('onload')
    expect(html).toContain('oauth-error')
  })

  it('pins the only inline script with a CSP hash', async () => {
    const response = await popup('error=x')
    const csp = response.headers.get('content-security-policy') ?? ''

    expect(csp).toMatch(/script-src 'sha256-[A-Za-z0-9+/=]+'/)
    expect(csp).toContain("default-src 'none'")
    expect(csp).toContain("frame-ancestors 'none'")
  })

  it('posts success after a valid code exchange', async () => {
    const response = await popup('code=abc')
    const html = await response.text()

    expect(exchangeCodeForSessionMock).toHaveBeenCalledWith('abc')
    expect(html).toContain('"type":"oauth-success"')
  })

  it('does not leak the exchange error message', async () => {
    exchangeCodeForSessionMock.mockResolvedValue({ error: { message: '<b>internal detail</b>' } })
    const html = await (await popup('code=abc')).text()

    expect(html).not.toContain('internal detail')
    expect(html).toContain('oauth-error')
  })
})
