/**
 * Mail sent the moment ticket sales open ("la billetterie est ouverte, let's go"). Companion of the
 * teaser (saleTeaser.ts): everything shown comes from the event row, its tickets and its price tiers.
 */
import { getFeaturedEventFacts } from '@/lib/events/featuredEventFacts'
import { getNextPriceTier, parseTierDate, type EventPriceTier } from '@/types/EventPriceTier'
import type { Ticket } from '@/types/Ticket'
import { tshirtHeadline, type TshirtOffer } from '@/lib/tshirtOffer'
import { formatPrice } from '@/lib/pricing'
import { formatParisDay } from '@/lib/email/saleTeaser'

/** Sales opened less than this long ago: a stale cron entry must not announce an opening that is old news. */
export const SALE_OPEN_WINDOW_HOURS = 36

export interface SaleOpenEvent {
  id: string
  slug: string
  title: string
  date: string
  location: string | null
  status: string | null
  sales_start: string | null
  tshirt_offer_quota: number | null
  tickets?: Ticket[]
  price_tiers?: EventPriceTier[]
}

export interface SaleOpenContent {
  subject: string
  preview: string
  eventTitle: string
  eventDateLabel: string
  eventLocation: string | null
  /** "Dès 45 €", null when no ticket is priced. */
  priceLabel: string | null
  /** "Prochain palier de prix le 15 janvier", null without a later tier. */
  nextPriceLabel: string | null
  /** "T-shirt offert aux 60 premiers", null without an offer or once it is gone. */
  tshirtLine: string | null
  eventUrl: string
}

const HOUR_MS = 60 * 60 * 1000

/** Announced or on sale, opening instant passed but recent, and the event is still ahead. */
export function isSaleOpenDue(event: SaleOpenEvent, now: Date): boolean {
  const status = String(event.status ?? '').toLowerCase()
  if (status !== 'announced' && status !== 'on_sale') return false
  if (!event.sales_start) return false

  const salesStart = new Date(event.sales_start).getTime()
  const eventDate = new Date(event.date).getTime()
  if (Number.isNaN(salesStart) || Number.isNaN(eventDate)) return false

  const sinceOpening = now.getTime() - salesStart
  return sinceOpening >= 0 && sinceOpening <= SALE_OPEN_WINDOW_HOURS * HOUR_MS && eventDate > now.getTime()
}

export function buildSaleOpenContent(
  event: SaleOpenEvent,
  tshirtOffer: TshirtOffer | null,
  siteUrl: string,
  now: Date,
): SaleOpenContent {
  const facts = getFeaturedEventFacts({
    date: event.date,
    location: event.location ?? '',
    tickets: event.tickets,
    price_tiers: event.price_tiers,
  })
  const nextTier = getNextPriceTier(event.price_tiers ?? [], now)
  const nextTierDate = parseTierDate(nextTier?.available_from ?? null)
  const nextPriceLabel = nextTierDate
    ? `Prochain palier de prix le ${formatParisDay(nextTierDate.toISOString()).split(' ').slice(1).join(' ')}`
    : null
  const tshirtLine = tshirtOffer ? tshirtHeadline(tshirtOffer) : null

  const url = new URL(`${siteUrl.replace(/\/$/, '')}/events/${event.slug}`)
  url.searchParams.set('utm_source', 'email')
  url.searchParams.set('utm_medium', 'marketing')
  url.searchParams.set('utm_campaign', `sale_open_${event.slug}`)

  const eventDateLabel = formatParisDay(event.date, { withYear: true })
  return {
    subject: "La billetterie est ouverte, let's go !",
    preview: tshirtLine
      ? `${tshirtLine}. ${eventDateLabel}${event.location ? `, ${event.location}` : ''}.`
      : `${eventDateLabel}${event.location ? `, ${event.location}` : ''}. Prends ta place.`,
    eventTitle: event.title,
    eventDateLabel,
    eventLocation: event.location,
    priceLabel: facts.lowestPriceCents === null ? null : `Dès ${formatPrice(facts.lowestPriceCents, facts.currency)}`,
    nextPriceLabel,
    tshirtLine,
    eventUrl: url.toString(),
  }
}

/** One campaign per event: a rerun of the cron resumes it and never mails an address twice. */
export const saleOpenCampaignKey = (event: Pick<SaleOpenEvent, 'id'>) => `sale-open:${event.id}`
