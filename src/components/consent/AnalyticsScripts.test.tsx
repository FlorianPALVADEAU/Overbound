import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { AnalyticsScripts } from './AnalyticsScripts'
import { writeConsent } from './consent'

const navigation = vi.hoisted(() => ({ pathname: '/b' }))
vi.mock('next/navigation', () => ({ usePathname: () => navigation.pathname }))
vi.mock('next/script', () => ({ default: () => null }))
vi.mock('@sentry/nextjs', () => ({}))

afterEach(() => {
  cleanup()
  localStorage.clear()
  Reflect.deleteProperty(window, 'overboundAdsConsent')
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it('counts variant B once after consent and excludes private routes', () => {
  vi.stubEnv('NEXT_PUBLIC_OPENAI_ADS_PIXEL_ID', 'test')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({}))
  const pixel = vi.fn()
  vi.stubGlobal('oaiq', pixel)
  writeConsent({ analytics: false, marketing: true })
  const view = render(<AnalyticsScripts />)
  view.rerender(<AnalyticsScripts />)
  navigation.pathname = '/account'
  view.rerender(<AnalyticsScripts />)
  expect(pixel.mock.calls.filter(([command]) => command === 'measure')).toEqual([
    ['measure', 'page_viewed', { type: 'contents' }, { opt_out: true }],
  ])
})
