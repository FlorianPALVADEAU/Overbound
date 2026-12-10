import { describe, expect, it } from 'vitest'
import { BASELINE_CSP, BASELINE_CSP_SOURCE, SECURITY_HEADERS } from './securityHeaders'

const header = (name: string) => [...SECURITY_HEADERS, BASELINE_CSP].find((entry) => entry.key === name)?.value

describe('SECURITY_HEADERS', () => {
  it('forbids framing by another site, base tag hijacking and plugins', () => {
    const csp = header('Content-Security-Policy') ?? ''
    expect(csp).toContain("frame-ancestors 'self'")
    expect(csp).toContain("base-uri 'self'")
    expect(csp).toContain("object-src 'none'")
    expect(header('X-Frame-Options')).toBe('SAMEORIGIN')
  })

  it('stops MIME sniffing and full-URL referrers', () => {
    expect(header('X-Content-Type-Options')).toBe('nosniff')
    expect(header('Referrer-Policy')).toBe('strict-origin-when-cross-origin')
  })

  it('never restricts the scripts the site depends on', () => {
    const csp = header('Content-Security-Policy') ?? ''
    expect(csp).not.toContain('script-src')
    expect(csp).not.toContain('default-src')
  })

  it('leaves the popup callback its own strict CSP', () => {
    const source = new RegExp(`^${BASELINE_CSP_SOURCE}$`)
    expect(source.test('/auth/callback/popup')).toBe(false)
    expect(source.test('/')).toBe(true)
    expect(source.test('/auth/callback')).toBe(true)
    expect(source.test('/auth/callback/popup-other')).toBe(true)
    expect(SECURITY_HEADERS.some((entry) => entry.key === 'Content-Security-Policy')).toBe(false)
  })
})
