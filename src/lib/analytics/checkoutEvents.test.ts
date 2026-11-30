// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { trackCheckoutStep } from './checkoutEvents'

const context = { eventId: 'e1', eventSlug: 'ultra', eventTitle: 'Ultra' }

describe('trackCheckoutStep', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('pushes a checkout_step event with the step name', () => {
    const dataLayer: Array<Record<string, unknown>> = []
    const gtag = vi.fn()
    vi.stubGlobal('window', { dataLayer, gtag })
    trackCheckoutStep(context, 'consent_done')
    expect(dataLayer).toEqual([{ event: 'checkout_step', event_slug: 'ultra', event_id: 'e1', checkout_step: 'consent_done' }])
    expect(gtag).toHaveBeenCalledWith('event', 'checkout_step', expect.objectContaining({ checkout_step: 'consent_done' }))
  })

  it('does nothing without a browser window or without tags', () => {
    expect(() => trackCheckoutStep(context, 'participants_done')).not.toThrow()
    vi.stubGlobal('window', {})
    expect(() => trackCheckoutStep(context, 'participants_done')).not.toThrow()
  })
})
