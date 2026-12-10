import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

/**
 * Binds what the server priced to what /api/registrations/create later creates.
 *
 * Pentest 2026-12-10, CAND-09: the free-order path trusted a `free_…` id and
 * metadata sent by the browser, so anyone could register for 0 €. The same
 * gap let a paid PaymentIntent be replayed with more or dearer bibs than paid
 * for. The fingerprint names the order; the free-order token is signed by the
 * server, the Stripe metadata is written by the server: neither comes from the
 * request body.
 */

export interface OrderShape {
  eventId: string
  userId: string
  /** Ticket of each bib, in participant order. */
  participantTicketIds: string[]
  upsells: Array<{ upsellId: string; quantity: number }>
}

export const orderFingerprint = (order: OrderShape): string => {
  const upsells = order.upsells
    .filter((line) => line.quantity > 0)
    .map((line) => [line.upsellId, line.quantity] as const)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  const canonical = JSON.stringify({
    v: 1,
    eventId: order.eventId,
    userId: order.userId,
    tickets: order.participantTicketIds,
    upsells,
  })
  return createHash('sha256').update(canonical, 'utf8').digest('hex')
}

export const FREE_ORDER_ID_PATTERN = /^free_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
export const STRIPE_PAYMENT_INTENT_ID_PATTERN = /^pi_[A-Za-z0-9]{8,64}$/

/** A free order stays claimable for the time it takes to sign and submit the waiver. */
export const FREE_ORDER_TTL_MS = 2 * 60 * 60 * 1000

interface FreeOrderGrant {
  id: string
  fingerprint: string
  metadata: Record<string, string>
  expiresAt: number
}

export type FreeOrderVerification =
  | { ok: true; metadata: Record<string, string> }
  | { ok: false; reason: 'missing_secret' | 'malformed' | 'bad_signature' | 'expired' | 'other_order' }

const base64url = (value: Buffer | string) => Buffer.from(value).toString('base64url')

const sign = (payload: string, secret: string) => createHmac('sha256', secret).update(payload, 'utf8').digest()

export const signFreeOrder = (grant: FreeOrderGrant, secret: string): string => {
  if (!secret) throw new Error('CHECKOUT_SIGNING_SECRET is not set')
  const payload = base64url(JSON.stringify(grant))
  return `${payload}.${base64url(sign(payload, secret))}`
}

const isGrant = (value: unknown): value is FreeOrderGrant => {
  if (!value || typeof value !== 'object') return false
  const grant = value as Record<string, unknown>
  return (
    typeof grant.id === 'string' &&
    typeof grant.fingerprint === 'string' &&
    typeof grant.expiresAt === 'number' &&
    !!grant.metadata &&
    typeof grant.metadata === 'object' &&
    Object.values(grant.metadata as Record<string, unknown>).every((entry) => typeof entry === 'string')
  )
}

export const verifyFreeOrder = (
  token: string | null | undefined,
  expected: { id: string; fingerprint: string; now: number },
  secret: string | undefined,
): FreeOrderVerification => {
  if (!secret) return { ok: false, reason: 'missing_secret' }
  if (typeof token !== 'string') return { ok: false, reason: 'malformed' }
  const [payload, signature, extra] = token.split('.')
  if (!payload || !signature || extra !== undefined) return { ok: false, reason: 'malformed' }

  const given = Buffer.from(signature, 'base64url')
  const wanted = sign(payload, secret)
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return { ok: false, reason: 'bad_signature' }

  let grant: unknown
  try {
    grant = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
  } catch {
    return { ok: false, reason: 'malformed' }
  }
  if (!isGrant(grant)) return { ok: false, reason: 'malformed' }
  if (grant.expiresAt <= expected.now) return { ok: false, reason: 'expired' }
  if (grant.id !== expected.id || grant.fingerprint !== expected.fingerprint) return { ok: false, reason: 'other_order' }
  return { ok: true, metadata: grant.metadata }
}

/** Checks the server-written PaymentIntent metadata against the order being created. */
export const paidIntentMatchesOrder = (
  metadata: Record<string, string>,
  order: OrderShape,
): boolean => {
  if (metadata.user_id !== order.userId || metadata.event_id !== order.eventId) return false
  if (metadata.order_fingerprint) return metadata.order_fingerprint === orderFingerprint(order)
  // PaymentIntents created before the fingerprint existed: the bib count is the
  // only order fact they carry. No PaymentIntent created after this change lacks it.
  return Number(metadata.participant_count) === order.participantTicketIds.length
}
