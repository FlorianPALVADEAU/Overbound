import { describe, expect, it } from 'vitest'
import { resolvePaymentReturn } from './pendingPayment'
import type { CreateRegistrationRequest } from './registrationRequestSchema'

const pending = { paymentIntentId: 'pi_1', eventId: 'e1' } as unknown as CreateRegistrationRequest
const query = (status: string, id = 'pi_1') => `?ticket=t1&payment_intent=${id}&payment_intent_client_secret=s&redirect_status=${status}`

describe('resolvePaymentReturn', () => {
  it('ignores a page that is not a payment return', () => {
    expect(resolvePaymentReturn('?ticket=t1', pending)).toEqual({ kind: 'none' })
  })

  it('resumes the saved order when the payment succeeded', () => {
    expect(resolvePaymentReturn(query('succeeded'), pending)).toEqual({ kind: 'resume', request: pending })
  })

  it('reports a payment that was refused or abandoned', () => {
    expect(resolvePaymentReturn(query('failed'), pending)).toEqual({ kind: 'failed' })
  })

  it('reports a payment still being decided', () => {
    expect(resolvePaymentReturn(query('processing'), pending)).toEqual({ kind: 'processing', paymentIntentId: 'pi_1' })
  })

  it('flags a paid order this tab cannot register: nothing saved, or another payment', () => {
    expect(resolvePaymentReturn(query('succeeded'), null)).toEqual({ kind: 'lost', paymentIntentId: 'pi_1' })
    expect(resolvePaymentReturn(query('succeeded', 'pi_other'), pending)).toEqual({ kind: 'lost', paymentIntentId: 'pi_other' })
  })
})
