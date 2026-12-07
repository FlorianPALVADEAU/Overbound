import { expect, test } from '@playwright/test'
import { EVENT_SLUG, fillBirthDate, stubCheckoutApis } from './support/checkout'
import { assertNoElementOverflowsParent, assertNoHorizontalScroll, assertTapTargetsAreLargeEnough } from './support/layout'

// The generic responsive spec loads /register against the live database and
// often sees an empty page. This one renders the real checkout from stubbed
// APIs, in its two states: untouched, and with every error showing.

const assertLayout = async (page: import('@playwright/test').Page) => {
  await assertNoHorizontalScroll(page)
  await assertNoElementOverflowsParent(page)
  await assertTapTargetsAreLargeEnough(page)
}

test.describe('Checkout layout', () => {
  test.describe.configure({ timeout: 90_000 })

  test('the untouched checkout respects the responsive contract', async ({ page }) => {
    await stubCheckoutApis(page, { signedIn: true, ticketPriceCents: 5000 })
    await page.goto(`/events/${EVENT_SLUG}/register`)
    await page.locator('#participant-1-firstName').waitFor()
    await assertLayout(page)
  })

  test('the checkout with every error showing respects the responsive contract', async ({ page }) => {
    await stubCheckoutApis(page, { signedIn: true, ticketPriceCents: 5000 })
    await page.goto(`/events/${EVENT_SLUG}/register`)
    await fillBirthDate(page.locator('#participant-1-birthDate'), '1990-05-04')
    await page.locator('#participant-1-firstName').waitFor()
    await page.getByRole('button', { name: 'Payer en sécurité' }).filter({ visible: true }).first().click()
    await page.getByText('Ce champ est obligatoire.').first().waitFor()
    await assertLayout(page)
  })

  test('the checkout is a closed tunnel: no site navigation, footer or way out', async ({ page }) => {
    await stubCheckoutApis(page, { signedIn: true, ticketPriceCents: 5000 })
    await page.goto(`/events/${EVENT_SLUG}/register`)
    await page.locator('#participant-1-firstName').waitFor()

    await expect(page.getByRole('navigation')).toHaveCount(0)
    await expect(page.getByRole('contentinfo').filter({ hasText: 'Overbound' })).toHaveCount(0)
    await expect(page.getByText('Inscription et paiement sécurisés')).toBeVisible()
    await expect(page.getByRole('link', { name: /Quitter|Retour/ })).toHaveCount(0)
    await expect(page.locator('header a')).toHaveCount(0)
  })
})
