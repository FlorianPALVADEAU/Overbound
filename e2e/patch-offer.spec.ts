import { expect, test, type Page } from '@playwright/test'
import { EVENT_SLUG, stubCheckoutApis } from './support/checkout'
import { disableAutomaticPopups } from './support/popups'

// Temporary velcro patch offer (lib/patchOffer): remove with it. The clock is pinned, every API is stubbed.

const DURING = new Date('2026-12-24T12:00:00+01:00')
const AFTER = new Date('2026-12-26T00:00:00+01:00')
const HEADLINE = 'Patch velcro offert avec chaque billet'

const event = {
  id: '00000000-0000-4000-8000-00000000e2e0',
  slug: EVENT_SLUG,
  title: 'E2E Arena',
  date: '2030-09-12T06:00:00.000Z',
  location: 'Saint-Quentin-en-Yvelines',
  status: 'on_sale',
  capacity: 1000,
  tickets: [],
  price_tiers: [],
}

const stubFeatured = async (page: Page, now: Date) => {
  await page.clock.setFixedTime(now)
  await disableAutomaticPopups(page)
  await page.route('**/api/events/featured', (route) => route.fulfill({ json: { event, availableSpots: 120, tshirtOffer: null } }))
}

test('the bar runs during the offer and links to the checkout', async ({ page }) => {
  await stubFeatured(page, DURING)
  await page.goto('/blog')

  const bar = page.getByRole('region', { name: 'Offre patch velcro' })
  await expect(bar).toContainText(HEADLINE)
  await expect(bar.getByRole('link', { name: /J’en profite/ })).toHaveAttribute('href', `/events/${EVENT_SLUG}/register`)
})

test('the bar is gone after 25 December', async ({ page }) => {
  await stubFeatured(page, AFTER)
  await Promise.all([page.waitForResponse(/\/api\/events\/featured/), page.goto('/blog')])
  await expect(page.getByRole('region', { name: 'Offre patch velcro' })).toHaveCount(0)
})

test('the checkout reminds the offer', async ({ page }) => {
  await page.clock.setFixedTime(DURING)
  await stubCheckoutApis(page, { signedIn: true })
  await page.goto(`/events/${EVENT_SLUG}/register`)
  await expect(page.getByText(HEADLINE).last()).toBeVisible()
  // The stubbed checkout starts with one bib: its patch shows as won in the summary (bar dialog on a phone).
  if ((page.viewportSize()?.width ?? 0) >= 1024) await expect(page.getByText('Patch velcro débloqué !')).toBeVisible()
  else await expect(page.getByText('patch offert')).toBeVisible()
})

test('the success page counts one patch per ticket, none for a companion bib', async ({ page }) => {
  await disableAutomaticPopups(page)
  const ticket = { id: 't1', name: 'Primal OPEN' }
  const row = (id: string, companionOf: string | null) => ({
    id,
    email: `${id}@example.com`,
    race_format: 'open',
    start_time: null,
    created_at: '2026-12-24T10:00:00+00:00',
    companion_of: companionOf,
    ticket,
  })
  await page.route(`**/api/events/${EVENT_SLUG}/success**`, (route) =>
    route.fulfill({
      json: {
        tshirtWinners: 0,
        registrations: [row('a', null), row('b', null), row('c', 'a')],
        registration: {
          ...row('a', null),
          qr_code_token: 'qr',
          ticket: { ...ticket, race: null },
          event,
          order: { id: 'o1', amount_total: 0, currency: 'eur' },
        },
      },
    }),
  )
  await page.goto(`/events/${EVENT_SLUG}/success?registration_id=a`)
  await expect(page.getByText('2 patchs velcro offerts')).toBeVisible()
})
