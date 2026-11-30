import { describe, expect, it } from 'vitest'
import { checkoutPaymentMethods } from './paymentMethods'

describe('checkoutPaymentMethods', () => {
  it('keeps card and Link only until Klarna is switched on', () => {
    expect(checkoutPaymentMethods(false)).toEqual(['card', 'link'])
  })

  it('adds Klarna when enabled', () => {
    expect(checkoutPaymentMethods(true)).toEqual(['card', 'link', 'klarna'])
  })
})
