import { afterEach, expect, it, vi } from 'vitest'
import { writeConsent, readConsent } from '@/components/consent/consent'
import { measureAdsConversion, syncAdsConsent } from './openaiAds'

afterEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(window, 'overboundAdsConsent')
})

const purchase = () => measureAdsConversion('order_created', 'purchase_123', 2599, 'eur')

it('requires configuration and fresh marketing permission', () => {
  vi.stubEnv('NEXT_PUBLIC_OPENAI_ADS_PIXEL_ID', '')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({}))
  writeConsent({ analytics: true, marketing: true })
  vi.stubGlobal('oaiq', vi.fn())
  purchase()
  vi.stubEnv('NEXT_PUBLIC_OPENAI_ADS_PIXEL_ID', 'test')
  expect(readConsent()).toBeNull()
  purchase()
  writeConsent({ analytics: true, marketing: false })
  purchase()
  expect(Reflect.get(window, 'oaiq')).not.toHaveBeenCalled()
})

it('queues once, preserves cents and stops on withdrawal', () => {
  vi.stubEnv('NEXT_PUBLIC_OPENAI_ADS_PIXEL_ID', 'test')
  vi.stubGlobal('oaiq', undefined)
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({}))
  writeConsent({ analytics: false, marketing: true })
  purchase()
  purchase()
  syncAdsConsent()
  writeConsent({ analytics: false, marketing: false })
  syncAdsConsent()
  measureAdsConversion('checkout_started', 'other', 100, 'eur')
  expect(Reflect.get(window, 'oaiq').q.map((args: IArguments) => Array.from(args))).toEqual([
    ['consent', true],
    ['init', { pixelId: 'test' }],
    ['measure', 'order_created', { type: 'contents', amount: 2599, currency: 'EUR' }, { event_id: 'purchase_123', opt_out: true }],
    ['consent', false],
  ])
})

it('isolates SDK errors from checkout', () => {
  vi.stubEnv('NEXT_PUBLIC_OPENAI_ADS_PIXEL_ID', 'test')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({}))
  writeConsent({ analytics: false, marketing: true })
  vi.stubGlobal('oaiq', () => { throw Error('blocked') })
  expect(purchase).not.toThrow()
})

it('tracks the prepared payment separately and excludes free orders', async () => {
  vi.stubEnv('NEXT_PUBLIC_OPENAI_ADS_PIXEL_ID', 'test')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({}))
  const pixel = vi.fn()
  vi.stubGlobal('oaiq', pixel)
  writeConsent({ analytics: false, marketing: true })
  const { trackBeginCheckout } = await import('./checkoutEvents')
  trackBeginCheckout(
    { eventId: 'race', eventTitle: 'Race', eventSlug: 'race' },
    { paymentIntentId: 'pi_test', ticketIds: ['ticket'], totalCents: 3200, currency: 'eur' },
  )
  measureAdsConversion('order_created', 'purchase_free', 0, 'eur')
  expect(pixel.mock.calls.filter(([command]) => command === 'measure')).toEqual([
    ['measure', 'checkout_started', { type: 'contents', amount: 3200, currency: 'EUR' },
      { event_id: 'initiate_checkout_pi_test', opt_out: true }],
  ])
})
