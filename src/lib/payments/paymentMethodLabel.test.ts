import { describe, expect, it } from 'vitest'
import { paymentMethodLabel } from './paymentMethodLabel'

const charged = (type: string, wallet?: string) => ({
  payment_method_types: ['card', 'link', 'klarna'],
  latest_charge: { payment_method_details: { type, card: wallet ? { wallet: { type: wallet } } : null } },
})

describe('paymentMethodLabel', () => {
  it('names a Klarna payment Klarna, not the first method offered', () => {
    expect(paymentMethodLabel(charged('klarna'))).toBe('Klarna')
  })

  it('names a Link payment Link', () => {
    expect(paymentMethodLabel(charged('link'))).toBe('Link')
  })

  it('names a plain card payment, and a wallet payment after its wallet', () => {
    expect(paymentMethodLabel(charged('card'))).toBe('Carte bancaire')
    expect(paymentMethodLabel(charged('card', 'apple_pay'))).toBe('Apple Pay')
    expect(paymentMethodLabel(charged('card', 'google_pay'))).toBe('Google Pay')
  })

  it('falls back to the first offered method when the charge is not expanded, and to a neutral word without data', () => {
    expect(paymentMethodLabel({ payment_method_types: ['card'], latest_charge: 'ch_1' })).toBe('Carte bancaire')
    expect(paymentMethodLabel({ payment_method_types: ['free'] })).toBe('Code promotionnel')
    expect(paymentMethodLabel({})).toBe('Paiement')
  })
})
