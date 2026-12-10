import { describe, expect, it } from 'vitest'
import {
  FREE_ORDER_ID_PATTERN,
  orderFingerprint,
  paidIntentMatchesOrder,
  signFreeOrder,
  verifyFreeOrder,
} from './orderBinding'

const order = {
  eventId: 'event-1',
  userId: 'user-1',
  participantTicketIds: ['open', 'ranked'],
  upsells: [{ upsellId: 'b', quantity: 1 }, { upsellId: 'a', quantity: 2 }, { upsellId: 'c', quantity: 0 }],
}
const ID = 'free_11111111-1111-4111-8111-111111111111'
const SECRET = 'secret'

describe('orderFingerprint', () => {
  it('ignores upsell order and empty lines', () => {
    expect(orderFingerprint(order)).toBe(
      orderFingerprint({ ...order, upsells: [{ upsellId: 'a', quantity: 2 }, { upsellId: 'b', quantity: 1 }] }),
    )
  })

  it.each([
    ['another ticket', { participantTicketIds: ['ranked', 'ranked'] }],
    ['one more bib', { participantTicketIds: ['open', 'ranked', 'open'] }],
    ['another buyer', { userId: 'user-2' }],
    ['another event', { eventId: 'event-2' }],
    ['one more option', { upsells: [...order.upsells, { upsellId: 'd', quantity: 1 }] }],
  ])('changes with %s', (_label, change) => {
    expect(orderFingerprint({ ...order, ...change })).not.toBe(orderFingerprint(order))
  })
})

describe('free order token', () => {
  const token = (overrides: Partial<{ id: string; expiresAt: number }> = {}, secret = SECRET) =>
    signFreeOrder({ id: ID, fingerprint: orderFingerprint(order), metadata: { promo_codes: 'FREE' }, expiresAt: 2_000, ...overrides }, secret)
  const expected = { id: ID, fingerprint: orderFingerprint(order), now: 1_000 }

  it('returns the signed metadata for the order it was issued for', () => {
    expect(verifyFreeOrder(token(), expected, SECRET)).toEqual({ ok: true, metadata: { promo_codes: 'FREE' } })
  })

  it.each([
    ['missing', undefined, 'malformed'],
    ['garbage', 'abc', 'malformed'],
    ['three parts', 'a.b.c', 'malformed'],
  ] as const)('refuses a %s token', (_label, value, reason) => {
    expect(verifyFreeOrder(value, expected, SECRET)).toEqual({ ok: false, reason })
  })

  it('refuses a token signed with another secret', () => {
    expect(verifyFreeOrder(token({}, 'other'), expected, SECRET)).toEqual({ ok: false, reason: 'bad_signature' })
  })

  it('refuses a token whose payload was edited', () => {
    const [, signature] = token().split('.')
    const edited = Buffer.from(
      JSON.stringify({ id: ID, fingerprint: orderFingerprint(order), metadata: {}, expiresAt: 9_999 }),
    ).toString('base64url')
    expect(verifyFreeOrder(`${edited}.${signature}`, expected, SECRET)).toEqual({ ok: false, reason: 'bad_signature' })
  })

  it('refuses an expired token', () => {
    expect(verifyFreeOrder(token({ expiresAt: 1_000 }), expected, SECRET)).toEqual({ ok: false, reason: 'expired' })
  })

  it('refuses a token issued for another order', () => {
    expect(verifyFreeOrder(token(), { ...expected, fingerprint: 'x' }, SECRET)).toEqual({ ok: false, reason: 'other_order' })
    expect(verifyFreeOrder(token(), { ...expected, id: 'free_other' }, SECRET)).toEqual({ ok: false, reason: 'other_order' })
  })

  it('fails closed without a secret', () => {
    expect(verifyFreeOrder(token(), expected, undefined)).toEqual({ ok: false, reason: 'missing_secret' })
    expect(() => signFreeOrder({ id: ID, fingerprint: 'f', metadata: {}, expiresAt: 1 }, '')).toThrow()
  })

  it('accepts only server-shaped free order ids', () => {
    expect(FREE_ORDER_ID_PATTERN.test(ID)).toBe(true)
    expect(FREE_ORDER_ID_PATTERN.test('free_abc')).toBe(false)
  })
})

describe('paidIntentMatchesOrder', () => {
  const metadata = { user_id: 'user-1', event_id: 'event-1', order_fingerprint: orderFingerprint(order) }

  it('accepts the order that was paid for', () => {
    expect(paidIntentMatchesOrder(metadata, order)).toBe(true)
  })

  it('refuses another buyer, event or order', () => {
    expect(paidIntentMatchesOrder({ ...metadata, user_id: 'user-2' }, order)).toBe(false)
    expect(paidIntentMatchesOrder({ ...metadata, event_id: 'event-2' }, order)).toBe(false)
    expect(paidIntentMatchesOrder(metadata, { ...order, participantTicketIds: ['ranked', 'ranked'] })).toBe(false)
  })

  it('checks the bib count of a PaymentIntent created before fingerprints', () => {
    const legacy = { user_id: 'user-1', event_id: 'event-1', participant_count: '2' }
    expect(paidIntentMatchesOrder(legacy, order)).toBe(true)
    expect(paidIntentMatchesOrder(legacy, { ...order, participantTicketIds: ['open', 'open', 'open'] })).toBe(false)
  })
})
