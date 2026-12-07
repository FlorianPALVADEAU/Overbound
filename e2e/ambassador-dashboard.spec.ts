import { expect, test } from '@playwright/test'
import { assertNoElementOverflowsParent, assertNoHorizontalScroll, assertTapTargetsAreLargeEnough } from './support/layout'
import { disableAutomaticPopups } from './support/popups'

// Responsive contract (FDR-0015 §10) for the ambassador dashboard, on its fixed-data reference render.
const ROUTE = '/design/ambassadeur'

test.beforeEach(async ({ page }) => {
  await disableAutomaticPopups(page)
  // The cookie banner sits over the bottom tab bar until a choice is stored.
  await page.addInitScript(() => {
    window.localStorage.setItem('overbound-consent', JSON.stringify({ analytics: false, marketing: false, updatedAt: new Date().toISOString() }))
  })
  await page.goto(ROUTE)
  await expect(page.getByRole('heading', { name: /salut ada/i })).toBeVisible()
})

test('has no horizontal scroll', async ({ page }) => {
  await assertNoHorizontalScroll(page)
})

test('has no element overflowing its parent', async ({ page }) => {
  await assertNoElementOverflowsParent(page)
})

test('has no undersized tap target', async ({ page }) => {
  await assertTapTargetsAreLargeEnough(page)
})

test('puts the claim button and the share button on screen', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Réclamer' }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Partager' })).toBeVisible()
})

for (const tab of ['Amis', 'Paliers', 'Créateur', 'Profil']) {
  test(`keeps the layout contract on the ${tab} tab`, async ({ page }) => {
    await page.getByRole('button', { name: tab, exact: true }).click()
    await assertNoHorizontalScroll(page)
    await assertNoElementOverflowsParent(page)
    await assertTapTargetsAreLargeEnough(page)
  })
}
