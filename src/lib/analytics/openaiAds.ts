import { readConsent } from '@/components/consent/consent'

type Pixel = ((...args: unknown[]) => void) & { q?: IArguments[] }
type AdsWindow = Window & { oaiq?: Pixel; overboundAdsConsent?: boolean }

// Queue calls until next/script loads the SDK, including early confirmation effects.
export function syncAdsConsent(): Pixel | undefined {
  try {
    const pixelId = process.env.NEXT_PUBLIC_OPENAI_ADS_PIXEL_ID?.trim()
    if (!pixelId || typeof window === 'undefined') return
    const target = window as AdsWindow
    const allowed = readConsent()?.marketing === true
    if (!allowed && target.overboundAdsConsent === undefined) return
    if (!target.oaiq) {
      const queue: IArguments[] = []
      target.oaiq = Object.assign(function () {
        // The vendor bootstrap queues Arguments objects.
        // eslint-disable-next-line prefer-rest-params
        queue.push(arguments)
      }, { q: queue })
    }
    if (allowed !== target.overboundAdsConsent) {
      target.oaiq('consent', allowed)
      if (target.overboundAdsConsent === undefined) target.oaiq('init', { pixelId })
      target.overboundAdsConsent = allowed
    }
    if (allowed) return target.oaiq
  } catch {
    // Storage or SDK unavailable. Fail closed.
  }
}

export function measureAdsConversion(
  name: 'checkout_started' | 'order_created',
  eventId: string,
  amount: number,
  currency: string,
) {
  try {
    const pixel = syncAdsConsent()
    if (!pixel || !Number.isSafeInteger(amount) || amount <= 0) return
    const key = `openai-ads:${eventId}`
    if (sessionStorage.getItem(key)) return
    pixel('measure', name, { type: 'contents', amount, currency: currency.toUpperCase() },
      { event_id: eventId, opt_out: true })
    sessionStorage.setItem(key, '1')
  } catch {
    // Measurement must never interrupt registration.
  }
}
