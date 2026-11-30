import { describe, expect, it } from 'vitest'
import SaleOpenEmail from '@/emails/SaleOpenEmail'
import { renderEmail } from '@/lib/email/render'
import type { Ticket } from '@/types/Ticket'
import type { EventPriceTier } from '@/types/EventPriceTier'
import { buildSaleOpenContent, isSaleOpenDue, saleOpenCampaignKey, type SaleOpenEvent } from './saleOpen'

const EVENT: SaleOpenEvent = {
  id: 'evt-1',
  slug: 'ultra-arena-2027',
  title: 'Overbound - Backyard à obstacles 2027',
  date: '2027-04-24T06:00:00Z',
  location: 'Base de Loisirs de Saint-Quentin-En-Yvelines',
  status: 'on_sale',
  // 07:00 in Paris (CET)
  sales_start: '2026-12-01T06:00:00Z',
  tshirt_offer_quota: 60,
  tickets: [{ id: 't1', name: 'OPEN', final_price_cents: 4500, currency: 'EUR' }] as unknown as Ticket[],
  price_tiers: [],
}

const AFTER_OPENING = new Date('2026-12-01T06:05:00Z')

describe('isSaleOpenDue', () => {
  it('is due right after the opening, whether the status flipped yet or not', () => {
    expect(isSaleOpenDue(EVENT, AFTER_OPENING)).toBe(true)
    expect(isSaleOpenDue({ ...EVENT, status: 'announced' }, AFTER_OPENING)).toBe(true)
  })

  it('is not due before the opening: the mail must never claim sales are open when they are not', () => {
    expect(isSaleOpenDue(EVENT, new Date('2026-12-01T05:59:59Z'))).toBe(false)
  })

  it('is not due long after the opening, so a stale cron entry stays silent', () => {
    expect(isSaleOpenDue(EVENT, new Date('2026-12-03T06:00:00Z'))).toBe(false)
  })

  it('is not due for a draft, a cancelled event or an event without opening date', () => {
    expect(isSaleOpenDue({ ...EVENT, status: 'draft' }, AFTER_OPENING)).toBe(false)
    expect(isSaleOpenDue({ ...EVENT, status: 'cancelled' }, AFTER_OPENING)).toBe(false)
    expect(isSaleOpenDue({ ...EVENT, sales_start: null }, AFTER_OPENING)).toBe(false)
  })

  it('is not due once the event is over', () => {
    expect(isSaleOpenDue({ ...EVENT, date: '2026-11-01T06:00:00Z' }, AFTER_OPENING)).toBe(false)
  })
})

describe('buildSaleOpenContent', () => {
  it('builds subject, price, T-shirt line and tracked link from the data', () => {
    const content = buildSaleOpenContent(
      EVENT,
      { quota: 60, claimed: 0, remaining: 60 },
      'https://overbound-race.com/',
      AFTER_OPENING,
    )

    expect(content.subject).toBe("La billetterie est ouverte, let's go !")
    expect(content.priceLabel).toBe('Dès 45 €')
    expect(content.tshirtLine).toBe('T-shirt offert aux 60 premiers')
    expect(content.eventDateLabel).toBe('samedi 24 avril 2027')
    expect(content.nextPriceLabel).toBeNull()
    expect(content.eventUrl).toBe(
      'https://overbound-race.com/events/ultra-arena-2027?utm_source=email&utm_medium=marketing&utm_campaign=sale_open_ultra-arena-2027',
    )
  })

  it('announces the next price tier only when one exists', () => {
    const tiers = [
      { id: 'a', name: 'Lancement', discount_percentage: 0, available_from: '2026-12-01T00:00:00Z', available_until: '2027-01-15T00:00:00Z', display_order: 1 },
      { id: 'b', name: 'Standard', discount_percentage: 0, available_from: '2027-01-15T00:00:00Z', available_until: null, display_order: 2 },
    ] as unknown as EventPriceTier[]

    const content = buildSaleOpenContent({ ...EVENT, price_tiers: tiers }, null, 'https://x.test', AFTER_OPENING)

    expect(content.nextPriceLabel).toBe('Prochain palier de prix le 15 janvier')
  })

  it('drops the T-shirt line without an offer and once the stock is gone', () => {
    expect(buildSaleOpenContent(EVENT, null, 'https://x.test', AFTER_OPENING).tshirtLine).toBeNull()
    expect(
      buildSaleOpenContent(EVENT, { quota: 60, claimed: 60, remaining: 0 }, 'https://x.test', AFTER_OPENING).tshirtLine,
    ).toBeNull()
  })

  it('keys the campaign on the event, so a rerun resumes it', () => {
    expect(saleOpenCampaignKey(EVENT)).toBe('sale-open:evt-1')
  })
})

describe('SaleOpenEmail', () => {
  it('shows the opening, the offer, both buttons and the unsubscribe link, with no en dash', async () => {
    const html = await renderEmail(
      SaleOpenEmail({
        firstName: 'Léa',
        content: buildSaleOpenContent(
          EVENT,
          { quota: 60, claimed: 0, remaining: 60 },
          'https://overbound-race.com',
          AFTER_OPENING,
        ),
        unsubscribeUrl: 'https://overbound-race.com/unsubscribe/token',
      }),
    )

    expect(html).toContain('est ouverte.')
    expect(html).toContain('Léa, c&#x27;est')
    expect(html).toContain('T-shirt offert aux 60 premiers')
    expect(html).toContain('Je prends ma place')
    expect(html).toContain('Je m&#x27;inscris maintenant')
    expect(html).toContain('https://overbound-race.com/unsubscribe/token')
    expect(html).not.toContain(String.fromCharCode(0x2013))
  })

  it('leaves the T-shirt band and the price line out without data', async () => {
    const html = await renderEmail(
      SaleOpenEmail({
        content: buildSaleOpenContent({ ...EVENT, tickets: [] }, null, 'https://overbound-race.com', AFTER_OPENING),
        unsubscribeUrl: 'https://overbound-race.com/unsubscribe/token',
      }),
    )

    expect(html).not.toContain('T-shirt offert')
    expect(html).not.toContain('Dès ')
  })
})
