import { describe, expect, it } from 'vitest'
import {
  AUTH_CONFIG_ERROR_MESSAGE,
  buildAuthCallbackUrl,
  isExistingAccountSignup,
  isValidEmail,
  mapRegisterAuthErrorMessage,
  mapOAuthCallbackErrorMessage,
  mapResendConfirmationErrorMessage,
  registerValidationErrorMessage,
  resolveAuthBaseUrl,
  resolveSafeNextPath,
  validateRegisterInput,
} from './clientValidation'

describe('isValidEmail', () => {
  it('accepts valid email formats', () => {
    expect(isValidEmail('user@example.com')).toBe(true)
    expect(isValidEmail('john.doe+race@sub.domain.fr')).toBe(true)
  })

  it('rejects malformed emails', () => {
    expect(isValidEmail('invalid')).toBe(false)
    expect(isValidEmail('user@')).toBe(false)
    expect(isValidEmail('@domain.com')).toBe(false)
  })
})

describe('resolveSafeNextPath', () => {
  it('returns /account by default', () => {
    expect(resolveSafeNextPath(null)).toBe('/account')
    expect(resolveSafeNextPath(undefined)).toBe('/account')
    expect(resolveSafeNextPath('https://evil.com')).toBe('/account')
  })

  it.each([
    '//example.org',
    '//example.org/path',
    '/\\example.org',
    '/\\/example.org',
    '\\\\example.org',
    '/\r\nSet-Cookie:x',
    '/\tevil',
    'javascript:alert(1)',
    ' /account',
  ])('rejects open redirect payload %s (pentest CAND-05)', (payload) => {
    expect(resolveSafeNextPath(payload)).toBe('/account')
  })

  it('keeps internal paths', () => {
    expect(resolveSafeNextPath('/account')).toBe('/account')
    expect(resolveSafeNextPath('/events/abc/register')).toBe('/events/abc/register')
  })
})

describe('resolveAuthBaseUrl and buildAuthCallbackUrl', () => {
  it('prefers the canonical env site URL over the runtime origin, and trims trailing slash', () => {
    // OAuth must start and finish on the same host: middleware redirects any
    // non-canonical host to NEXT_PUBLIC_SITE_URL before the callback route
    // can exchange the PKCE code, so the runtime origin (e.g. apex domain,
    // preview domain) must never win over the canonical env URL here.
    const base = resolveAuthBaseUrl('https://overbound-race.com/', 'https://www.overbound-race.com')
    expect(base).toBe('https://www.overbound-race.com')
  })

  it('falls back to runtime origin when no env url is configured', () => {
    const base = resolveAuthBaseUrl('https://overbound-race.com/', undefined)
    expect(base).toBe('https://overbound-race.com')
  })

  it('returns null when no base is available', () => {
    expect(resolveAuthBaseUrl(undefined, undefined)).toBeNull()
    expect(AUTH_CONFIG_ERROR_MESSAGE.length).toBeGreaterThan(0)
  })

  it('builds callback url with encoded next path', () => {
    const url = buildAuthCallbackUrl('https://overbound-race.com', '/events/x/register?ticket=1')
    expect(url).toBe(
      'https://overbound-race.com/auth/callback?next=%2Fevents%2Fx%2Fregister%3Fticket%3D1',
    )
  })
})

describe('validateRegisterInput', () => {
  const valid = {
    firstName: 'Jean',
    lastName: 'Dupont',
    email: 'runner@overbound.com',
    password: '123456',
    confirmPassword: '123456',
  }

  it('validates required fields and format', () => {
    expect(
      validateRegisterInput({ ...valid, email: '' }),
    ).toBe('missing_required_fields')
    expect(
      validateRegisterInput({ ...valid, email: 'bad' }),
    ).toBe('invalid_email')
    expect(
      validateRegisterInput({ ...valid, email: 'a@b.com', password: '123', confirmPassword: '123' }),
    ).toBe('password_too_short')
    expect(
      validateRegisterInput({
        ...valid,
        email: 'a@b.com',
        password: '123456',
        confirmPassword: '654321',
      }),
    ).toBe('password_mismatch')
  })

  it('requires first name and last name', () => {
    expect(validateRegisterInput({ ...valid, firstName: '' })).toBe('missing_required_fields')
    expect(validateRegisterInput({ ...valid, lastName: '' })).toBe('missing_required_fields')
  })

  it('treats blank-only names as missing', () => {
    expect(validateRegisterInput({ ...valid, firstName: '   ' })).toBe('missing_required_fields')
    expect(validateRegisterInput({ ...valid, lastName: '  ' })).toBe('missing_required_fields')
  })

  it('returns null when input is valid', () => {
    expect(validateRegisterInput(valid)).toBeNull()
  })

  it('maps validation errors to user-friendly messages', () => {
    expect(registerValidationErrorMessage('missing_required_fields')).toContain('obligatoires')
    expect(registerValidationErrorMessage('invalid_email')).toContain('invalide')
    expect(registerValidationErrorMessage('password_too_short')).toContain('6')
    expect(registerValidationErrorMessage('password_mismatch')).toContain('correspondent')
  })
})

describe('auth error mapping', () => {
  it('maps already-registered errors to explicit guidance', () => {
    expect(mapRegisterAuthErrorMessage('User already registered')).toContain('déjà utilisée')
    expect(mapRegisterAuthErrorMessage('This user already exists')).toContain('déjà utilisée')
  })

  it('keeps unknown register errors unchanged', () => {
    const message = 'Unexpected provider error'
    expect(mapRegisterAuthErrorMessage(message)).toBe(message)
  })

  it('maps resend rate-limit messages', () => {
    expect(mapResendConfirmationErrorMessage('For security purposes, please wait')).toContain(
      'Trop de demandes',
    )
    expect(mapResendConfirmationErrorMessage('Too many requests')).toContain('Trop de demandes')
  })

  it('keeps non-rate-limit resend errors unchanged', () => {
    const message = 'SMTP unavailable'
    expect(mapResendConfirmationErrorMessage(message)).toBe(message)
  })

  it('maps oauth callback webview errors to external browser guidance', () => {
    expect(mapOAuthCallbackErrorMessage('access_denied')).toContain('Safari/Chrome')
    expect(mapOAuthCallbackErrorMessage('OAuth provider error: Browser blocked')).toContain(
      'Safari/Chrome',
    )
  })

  it('keeps unknown oauth callback errors unchanged', () => {
    const message = 'Unexpected token exchange issue'
    expect(mapOAuthCallbackErrorMessage(message)).toBe(message)
  })
})

describe('isExistingAccountSignup', () => {
  it('detects Supabase obfuscated signup of an existing account', () => {
    expect(isExistingAccountSignup({ identities: [] })).toBe(true)
  })

  it('accepts a genuinely new user', () => {
    expect(isExistingAccountSignup({ identities: [{}] })).toBe(false)
    expect(isExistingAccountSignup(null)).toBe(false)
    expect(isExistingAccountSignup({})).toBe(false)
  })
})
