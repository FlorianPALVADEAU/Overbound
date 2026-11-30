/**
 * Payment methods offered at checkout, one list for the card form and the PaymentIntent: Stripe
 * rejects a PaymentIntent that names a method the account has not enabled, so Klarna ships dark
 * and is switched on with NEXT_PUBLIC_KLARNA_ENABLED=true once it is active in the Stripe dashboard.
 */
export const checkoutPaymentMethods = (klarnaEnabled: boolean = process.env.NEXT_PUBLIC_KLARNA_ENABLED === 'true'): string[] =>
  klarnaEnabled ? ['card', 'link', 'klarna'] : ['card', 'link']
