/** The slice of a Stripe PaymentIntent (with `latest_charge` expanded) needed to name the payment method. */
export interface PaidIntent {
  payment_method_types?: string[] | null
  latest_charge?: {
    payment_method_details?: { type?: string | null; card?: { wallet?: { type?: string | null } | null } | null } | null
  } | string | null
}

const LABELS: Record<string, string> = {
  card: 'Carte bancaire',
  klarna: 'Klarna',
  link: 'Link',
  paypal: 'PayPal',
  apple_pay: 'Apple Pay',
  google_pay: 'Google Pay',
  free: 'Code promotionnel',
}

/**
 * Receipt label of how the buyer really paid. `payment_method_types` only lists what was offered
 * (always "card" first), so the charge is read instead; a card paid through a wallet is named after it.
 */
export const paymentMethodLabel = (intent: PaidIntent): string => {
  const charge = typeof intent.latest_charge === 'object' ? intent.latest_charge : null
  const details = charge?.payment_method_details
  const wallet = details?.type === 'card' ? details.card?.wallet?.type : null
  const method = wallet ?? details?.type ?? intent.payment_method_types?.[0]
  return method ? (LABELS[method] ?? method.toUpperCase()) : 'Paiement'
}
