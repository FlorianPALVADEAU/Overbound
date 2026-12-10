import { createHmac, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'

/** The link of the confirmation email lives two days: long enough for a busy inbox, short enough to stay a proof. */
export const POPUP_CONFIRMATION_TTL_MS = 48 * 60 * 60 * 1000

/** Separates these tokens from the unsubscribe and re-consent ones, which share the same secret. */
const DOMAIN = 'popup-subscribe-confirmation.v1'

const payloadSchema = z.object({
  email: z.string().email(),
  firstName: z.string().min(1).max(100),
  promotionId: z.string().uuid(),
  expiresAt: z.number().int(),
})

export type PopupConfirmationPayload = z.infer<typeof payloadSchema>

export type PopupConfirmationResult =
  | { ok: true; payload: PopupConfirmationPayload }
  | { ok: false; reason: 'INVALID' | 'EXPIRED' }

const sign = (body: string, secret: string) =>
  createHmac('sha256', secret).update(`${DOMAIN}.${body}`).digest('base64url')

const readSecret = () => {
  const secret = process.env.UNSUBSCRIBE_SECRET
  if (!secret) throw new Error('UNSUBSCRIBE_SECRET environment variable is not set')
  return secret
}

/** Stateless proof that the owner of `email` clicked the link: nothing is stored until they do. */
export const createPopupConfirmationToken = (
  data: { email: string; firstName: string; promotionId: string },
  now: number = Date.now(),
): string => {
  const payload: PopupConfirmationPayload = { ...data, expiresAt: now + POPUP_CONFIRMATION_TTL_MS }
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  return `${body}.${sign(body, readSecret())}`
}

export const verifyPopupConfirmationToken = (token: string, now: number = Date.now()): PopupConfirmationResult => {
  const parts = token.split('.')
  if (parts.length !== 2) return { ok: false, reason: 'INVALID' }
  const [body, signature] = parts

  const expected = Buffer.from(sign(body, readSecret()))
  const received = Buffer.from(signature)
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    return { ok: false, reason: 'INVALID' }
  }

  let parsed: PopupConfirmationPayload
  try {
    parsed = payloadSchema.parse(JSON.parse(Buffer.from(body, 'base64url').toString('utf-8')))
  } catch {
    return { ok: false, reason: 'INVALID' }
  }
  if (parsed.expiresAt < now) return { ok: false, reason: 'EXPIRED' }
  return { ok: true, payload: parsed }
}
