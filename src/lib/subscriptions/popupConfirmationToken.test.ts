import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  POPUP_CONFIRMATION_TTL_MS,
  createPopupConfirmationToken,
  verifyPopupConfirmationToken,
} from './popupConfirmationToken'
import { generateUnsubscribeToken } from '@/lib/email/unsubscribe'

const DATA = { email: 'runner@example.com', firstName: 'Alex', promotionId: '11111111-1111-4111-8111-111111111111' }
const NOW = 1_800_000_000_000

describe('popup confirmation token', () => {
  const previous = process.env.UNSUBSCRIBE_SECRET
  beforeEach(() => { process.env.UNSUBSCRIBE_SECRET = 'test-secret' })
  afterEach(() => { process.env.UNSUBSCRIBE_SECRET = previous })

  it('round-trips the sign-up data', () => {
    const result = verifyPopupConfirmationToken(createPopupConfirmationToken(DATA, NOW), NOW + 1000)
    expect(result).toEqual({ ok: true, payload: { ...DATA, expiresAt: NOW + POPUP_CONFIRMATION_TTL_MS } })
  })

  it('refuses an expired link', () => {
    const token = createPopupConfirmationToken(DATA, NOW)
    expect(verifyPopupConfirmationToken(token, NOW + POPUP_CONFIRMATION_TTL_MS + 1)).toEqual({ ok: false, reason: 'EXPIRED' })
  })

  it('refuses a token whose data was edited', () => {
    const [body, signature] = createPopupConfirmationToken(DATA, NOW).split('.')
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url').toString()), email: 'victim@example.com' })).toString('base64url')
    expect(verifyPopupConfirmationToken(`${forged}.${signature}`, NOW)).toEqual({ ok: false, reason: 'INVALID' })
  })

  it('refuses a token signed with another secret', () => {
    const token = createPopupConfirmationToken(DATA, NOW)
    process.env.UNSUBSCRIBE_SECRET = 'other-secret'
    expect(verifyPopupConfirmationToken(token, NOW)).toEqual({ ok: false, reason: 'INVALID' })
  })

  it('does not accept an unsubscribe token, even though both use the same secret', () => {
    const unsubscribe = generateUnsubscribeToken({ email: DATA.email })
    expect(verifyPopupConfirmationToken(unsubscribe)).toEqual({ ok: false, reason: 'INVALID' })
  })

  it('refuses garbage', () => {
    for (const token of ['', 'abc', 'a.b.c', '.', 'x.y']) {
      expect(verifyPopupConfirmationToken(token)).toEqual({ ok: false, reason: 'INVALID' })
    }
  })
})
