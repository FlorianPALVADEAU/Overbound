import { expect, test, type Page } from '@playwright/test'
import {
  OPEN_TICKET_ID,
  RECIPE_EVENT_SLUG,
  TEST_CARDS,
  clickPay,
  expectSuccess,
  fillParticipant,
  openCheckout,
  prepareBrowser,
  recipeEnabled,
  signIn,
  signWaiver,
  soloUser,
  summaryTotalCents,
} from './support/stripeRecipe'
import {
  answer3DSecure,
  chooseKlarna,
  completeKlarnaSandbox,
  fillCard,
  registrationsFor,
  stripePaymentIntent,
  trackPaymentIntent,
} from './support/paymentMethods'

// Payment methods of the checkout, Stripe TEST mode + Klarna sandbox, real orders in the dev database.
// Run with: E2E_STRIPE_RECIPE=1 + the E2E_* accounts + PLAYWRIGHT_BASE_URL=… (dev server with NEXT_PUBLIC_KLARNA_ENABLED=true)
//   npx playwright test e2e/stripe-payment-methods.spec.ts --project=functional-desktop-1280x800
// Not simulable here: Apple Pay and Google Pay (a browser wallet, no test hook) and Link (needs a Link account and an SMS code).

const readyToPay = async (page: Page) => {
  await openCheckout(page, OPEN_TICKET_ID)
  await fillParticipant(page, 1, { wave: true })
  await signWaiver(page)
  expect(await summaryTotalCents(page)).toBe(5000)
}

// Not the Next.js route announcer, an empty role=alert on every page.
const visibleAlert = (page: Page) => page.locator('[role="alert"]:not(#__next-route-announcer__)').filter({ visible: true }).first()

test.describe('Payment methods', () => {
  test.skip(!recipeEnabled(), 'opt-in: creates real orders (E2E_STRIPE_RECIPE=1)')
  test.describe.configure({ timeout: 240_000 })

  test.beforeEach(async ({ page }) => {
    await prepareBrowser(page)
    await signIn(page, soloUser())
  })

  test('Klarna: paid in the sandbox, registered once, charged as Klarna', async ({ page }) => {
    const seen = trackPaymentIntent(page)
    await readyToPay(page)
    await chooseKlarna(page)
    await clickPay(page)
    await completeKlarnaSandbox(page, 'pay')
    await expectSuccess(page)

    expect(seen.id).toMatch(/^pi_/)
    const intent = await stripePaymentIntent(seen.id as string)
    expect(intent.status).toBe('succeeded')
    expect(intent.payment_method_types).toContain('klarna')
    expect(intent.latest_charge?.payment_method_details?.type).toBe('klarna')
    expect(await registrationsFor(seen.id as string)).toBe(1)
  })

  test('Klarna: closed without paying, the shopper is told and nothing is registered', async ({ page }) => {
    const seen = trackPaymentIntent(page)
    await readyToPay(page)
    await chooseKlarna(page)
    await clickPay(page)
    await completeKlarnaSandbox(page, 'cancel')

    await expect(visibleAlert(page)).toContainText(/refusé|interrompu|annul/i, { timeout: 30_000 })
    expect(page.url()).toContain('redirect_status=failed')
    if (seen.id) expect(await registrationsFor(seen.id)).toBe(0)
  })

  test('return from a payment site: refused, pending and unknown orders are explained', async ({ page }) => {
    const base = `/events/${RECIPE_EVENT_SLUG}/register?ticket=${OPEN_TICKET_ID}`
    await page.goto(`${base}&payment_intent=pi_fake&payment_intent_client_secret=x&redirect_status=failed`)
    await expect(visibleAlert(page)).toContainText(/Aucun montant n’a été prélevé/, { timeout: 30_000 })

    await page.goto(`${base}&payment_intent=pi_fake&payment_intent_client_secret=x&redirect_status=processing`)
    await expect(visibleAlert(page)).toContainText(/ne paie pas une seconde fois/i, { timeout: 30_000 })

    // Paid, but this tab never saved the order: support gets the reference instead of a silent loss.
    await page.goto(`${base}&payment_intent=pi_fake&payment_intent_client_secret=x&redirect_status=succeeded`)
    await expect(visibleAlert(page)).toContainText(/pi_fake/, { timeout: 30_000 })
  })

  test('card with 3-D Secure: authenticated, registered', async ({ page }) => {
    await readyToPay(page)
    await fillCard(page, TEST_CARDS.threeDSecure)
    await clickPay(page)
    await answer3DSecure(page, 'complete')
    await expectSuccess(page)
  })

  test('card with 3-D Secure: authentication failed, nothing registered', async ({ page }) => {
    await readyToPay(page)
    await fillCard(page, TEST_CARDS.threeDSecure)
    await clickPay(page)
    await answer3DSecure(page, 'fail')
    await expect(visibleAlert(page)).toBeVisible({ timeout: 45_000 })
    expect(page.url()).not.toContain('/success')
  })

  for (const [name, card] of [
    ['insufficient funds', TEST_CARDS.insufficientFunds],
    ['expired card', TEST_CARDS.expired],
    ['wrong security code', TEST_CARDS.wrongCvc],
  ] as const) {
    test(`card refused (${name}): an error, no registration`, async ({ page }) => {
      await readyToPay(page)
      await fillCard(page, card)
      await clickPay(page)
      await expect(visibleAlert(page)).toBeVisible({ timeout: 45_000 })
      expect(page.url()).not.toContain('/success')
    })
  }
})
