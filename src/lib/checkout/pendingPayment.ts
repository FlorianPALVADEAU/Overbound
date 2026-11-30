import type { CreateRegistrationRequest } from './registrationRequestSchema'

const PENDING_PAYMENT_KEY = 'overbound-pending-payment'

/**
 * Methods like Klarna send the visitor to another site and back, so the page that confirmed the
 * payment is gone when it succeeds. The request that registers the bibs is kept here, in the tab,
 * from the moment the payment is confirmed until the bibs exist.
 */
export const savePendingPayment = (request: CreateRegistrationRequest) => {
  try {
    sessionStorage.setItem(PENDING_PAYMENT_KEY, JSON.stringify(request))
  } catch {
    // Storage full or blocked: only a redirect-based payment loses its recovery, a card never needs it.
  }
}

export const readPendingPayment = (): CreateRegistrationRequest | null => {
  try {
    const raw = sessionStorage.getItem(PENDING_PAYMENT_KEY)
    return raw ? (JSON.parse(raw) as CreateRegistrationRequest) : null
  } catch {
    return null
  }
}

export const clearPendingPayment = () => {
  try {
    sessionStorage.removeItem(PENDING_PAYMENT_KEY)
  } catch {
    // Nothing to clear.
  }
}

export type PaymentReturn =
  | { kind: 'none' }
  /** The visitor came back from the payment site without paying. */
  | { kind: 'failed' }
  /** The method confirms later (the bank is still deciding). */
  | { kind: 'processing'; paymentIntentId: string }
  /** Paid, and the saved request tells what to register. */
  | { kind: 'resume'; request: CreateRegistrationRequest }
  /** Paid, but this tab no longer holds the order (other tab or device): support has to finish it. */
  | { kind: 'lost'; paymentIntentId: string }

/** Reads the query Stripe appends to the return URL, next to the request saved before leaving. */
export const resolvePaymentReturn = (search: string, pending: CreateRegistrationRequest | null): PaymentReturn => {
  const params = new URLSearchParams(search)
  const paymentIntentId = params.get('payment_intent')
  const status = params.get('redirect_status')
  if (!paymentIntentId || !status) return { kind: 'none' }
  if (status === 'failed') return { kind: 'failed' }
  if (status === 'processing' || status === 'pending') return { kind: 'processing', paymentIntentId }
  if (status !== 'succeeded') return { kind: 'none' }
  if (!pending || pending.paymentIntentId !== paymentIntentId) return { kind: 'lost', paymentIntentId }
  return { kind: 'resume', request: pending }
}
