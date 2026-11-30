import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, type Frame, type Page } from '@playwright/test'
import { clickPay } from './stripeRecipe'

// Payment methods of the checkout, against Stripe TEST mode and Klarna's sandbox. Nothing is stubbed.

/** Reads one key of .env.local (dev project): the e2e process only loads .env.e2e.local. */
const devEnv = (key: string): string => {
  const line = readFileSync(resolve(process.cwd(), '.env.local'), 'utf8')
    .split('\n')
    .find((entry) => entry.startsWith(`${key}=`))
  if (!line) throw new Error(`${key} missing from .env.local`)
  return line.slice(key.length + 1).trim().replace(/^["']|["']$/g, '')
}

export const stripePaymentIntent = async (id: string) => {
  const response = await fetch(`https://api.stripe.com/v1/payment_intents/${id}?expand[]=latest_charge`, {
    headers: { Authorization: `Bearer ${devEnv('STRIPE_SECRET_KEY')}` },
  })
  return (await response.json()) as {
    id: string
    status: string
    payment_method_types: string[]
    latest_charge?: { payment_method_details?: { type?: string } } | null
  }
}

/** Number of registrations the dev database holds for one PaymentIntent. */
export const registrationsFor = async (paymentIntentId: string): Promise<number> => {
  const url = `${devEnv('NEXT_PUBLIC_SUPABASE_URL')}/rest/v1/registrations?select=id&stripe_payment_intent_id=eq.${paymentIntentId}`
  const key = devEnv('SUPABASE_SERVICE_ROLE_KEY')
  const response = await fetch(url, { headers: { apikey: key, Authorization: `Bearer ${key}` } })
  return ((await response.json()) as unknown[]).length
}

/** Remembers every PaymentIntent id the page navigates through (the return URL of a redirect method carries it). */
export const trackPaymentIntent = (page: Page) => {
  const seen: { id: string | null } = { id: null }
  page.on('framenavigated', (frame) => {
    try {
      const id = new URL(frame.url()).searchParams.get('payment_intent')
      if (id) seen.id = id
    } catch {
      // A frame without a URL yet: nothing to read.
    }
  })
  return seen
}

const paymentFrame = async (page: Page): Promise<Frame> => {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const frame = page.frames().find((candidate) => candidate.url().includes('elements-inner-payment'))
    if (frame) return frame
    await page.waitForTimeout(500)
  }
  throw new Error('Stripe payment frame not found')
}

/** Opens the Klarna tab of the Payment Element. */
export const chooseKlarna = async (page: Page) => {
  const frame = await paymentFrame(page)
  await frame.getByText('Klarna', { exact: true }).first().click({ timeout: 30_000 })
  await expect(frame.getByText(/redirected/i).first()).toBeVisible({ timeout: 15_000 })
}

const uniq = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`
// Klarna's sandbox needs a valid-looking French mobile number, and remembers numbers and emails it has seen.
const freshPhone = () => `067${String(Math.floor(1_000_000 + Math.random() * 8_999_999))}`

const typeInto = async (page: Page, label: string | RegExp, value: string) => {
  for (const context of [page, ...page.frames()]) {
    const field = context.getByLabel(label).first()
    if (await field.count()) {
      await field.pressSequentially(value)
      return true
    }
  }
  return false
}

/**
 * Drives Klarna's sandbox from the redirect to the return on our site. `pay` creates a fresh Klarna
 * account (any 6-digit code works except 999999), adds a test card and confirms. `cancel` closes the
 * Klarna window instead. Returns once the browser is back on our origin.
 */
export const completeKlarnaSandbox = async (page: Page, outcome: 'pay' | 'cancel') => {
  const origin = new URL(page.url()).origin
  const email = `klarna${uniq()}@example.com`
  const phone = freshPhone()
  const sandbox = (url: string) => url.includes('klarna.com')

  await page.waitForURL((url) => sandbox(url.toString()), { timeout: 60_000 })

  for (let step = 0; step < 50; step += 1) {
    await page.waitForTimeout(2_500)
    if (page.url().startsWith(origin)) return
    const text = await page.locator('body').innerText({ timeout: 5_000 }).catch(() => '')
    if (page.url().startsWith(origin)) return
    if (process.env.E2E_DEBUG_KLARNA) console.log('KLARNA STEP', step, new Date().toISOString().slice(14, 19), page.url().slice(0, 30), text.replace(/\n/g, ' / ').slice(120, 520))

    if (outcome === 'cancel' && /Welcome to|verify your number|6-digit code|your email/i.test(text)) {
      // The shopper walks away from Klarna's first screen: close it.
      await page.getByRole('button', { name: /close|fermer/i }).first().click().catch(() => page.locator('button').last().click())
      await page.getByRole('button', { name: /cancel|leave|back to|quit|yes/i }).first().click({ timeout: 4_000 }).catch(() => undefined)
      continue
    }
    if (/Welcome to/i.test(text) && /Phone number/i.test(text)) {
      await page.getByRole('textbox').first().fill(phone)
      await page.getByRole('button', { name: 'Continue' }).click()
    } else if (/Enter the code from your email/i.test(text)) {
      await page.getByRole('textbox').first().fill('654321')
    } else if (/6-digit code/i.test(text)) {
      await page.getByRole('textbox').first().fill('123456')
    } else if (/your email\?/i.test(text)) {
      await page.getByRole('textbox').first().fill(email)
      await page.getByRole('button', { name: 'Continue' }).click()
    } else if (/Tell us a bit about you/i.test(text)) {
      await page.getByLabel('First name(s) on ID').fill('Test')
      await page.getByLabel('Last name(s) on ID').fill('Acheteur')
      await page.locator('#date_of_birth').pressSequentially('04051990')
      await page.getByLabel('Search legal address').pressSequentially('1 rue de Rivoli Paris')
      await page.getByRole('option').first().click({ timeout: 20_000 })
      await page.getByRole('button', { name: 'Create Klarna account' }).click()
    } else if (/won.t be charged in this step/i.test(text)) {
      await typeInto(page, 'Card number', '4111111111111111')
      for (const context of [page, ...page.frames()]) {
        const expiry = context.getByPlaceholder('MM/YY').first()
        if (await expiry.count()) {
          await expiry.pressSequentially('1234')
          break
        }
      }
      await typeInto(page, 'CVC', '123')
      await page.getByRole('button', { name: 'Add card' }).click()
    } else if (/will be charged/i.test(text)) {
      await page.getByRole('button', { name: /^Pay with/i }).click({ timeout: 15_000 }).catch(() => undefined)
    } else if (/Confirm and pay/i.test(text)) {
      await page.getByRole('button', { name: 'Continue' }).click({ timeout: 10_000 }).catch(() => undefined)
    }
  }
  throw new Error(`Klarna sandbox did not return to ${origin}: stuck on ${page.url().slice(0, 80)}`)
}

/** Types a card into the Payment Element without paying (3-D Secure, decline and error cards). */
export const fillCard = async (page: Page, card: string) => {
  const frame = page.frameLocator('iframe[name^="__privateStripeFrame"]').first()
  await frame.locator('[name="number"]').fill(card, { timeout: 30_000 })
  await frame.locator('[name="expiry"]').fill('1234')
  await frame.locator('[name="cvc"]').fill('123')
  const postal = frame.locator('[name="postalCode"]')
  if (await postal.count()) await postal.fill('75001')
}

/** Answers Stripe's test 3-D Secure window (nested frames), then lets the checkout carry on. */
export const answer3DSecure = async (page: Page, answer: 'complete' | 'fail') => {
  let acs: Frame | undefined
  for (let attempt = 0; attempt < 90 && !acs; attempt += 1) {
    acs = page.frames().find((candidate) => candidate.url().includes('3d_secure_2_test'))
    if (!acs) await page.waitForTimeout(500)
  }
  if (!acs) throw new Error('Stripe 3-D Secure test page did not open')
  await acs.getByRole('button', { name: answer === 'complete' ? /complete/i : /fail/i }).click({ timeout: 20_000 })
}

export const payClick = clickPay
