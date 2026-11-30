/**
 * Server side of the "ticket sales are open" mail, shared by the cron (`/api/cron/sale-open`) and the admin
 * page (`/api/admin/emails/sale-open`). One campaign key per event: whoever runs it, an address is mailed once.
 */
import SaleOpenEmail from '@/emails/SaleOpenEmail'
import { supabaseAdmin } from '@/lib/supabase/server'
import { renderEmail } from '@/lib/email/render'
import { getEmailAssetsBaseUrl } from '@/lib/email/config'
import { resolveAudience } from '@/lib/email/audience'
import { runCampaign, type CampaignRecipient, type CampaignReport } from '@/lib/email/campaign'
import { deliverMarketingMail, getMarketingTransportName } from '@/lib/email/transport'
import { generateMarketingUnsubscribeUrl } from '@/lib/email/unsubscribe'
import {
  buildSaleOpenContent,
  saleOpenCampaignKey,
  type SaleOpenContent,
  type SaleOpenEvent,
} from '@/lib/email/saleOpen'
import { loadTshirtOffer } from '@/lib/tshirtOfferServer'

/** About a thousand addresses at 14 per second; a rerun resumes whatever the budget leaves. */
export const SALE_OPEN_SEND_BUDGET_MS = 240_000
const AUDIENCE_LIST_SLUGS = ['events-announcements']
const NOTIFICATIONS_PAGE_SIZE = 1000

/** The event whose sales opened last. A preview or test also accepts an event that is not open yet. */
export async function loadSaleOpenEvent(
  now: Date,
  { includeUpcoming }: { includeUpcoming: boolean },
): Promise<SaleOpenEvent | null> {
  const query = supabaseAdmin()
    .from('events')
    .select('id, slug, title, date, location, status, sales_start, tshirt_offer_quota')
    .in('status', ['announced', 'on_sale'])
    .not('sales_start', 'is', null)
  const { data, error } = await (includeUpcoming ? query : query.lte('sales_start', now.toISOString()))
    .order('sales_start', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) {
    throw new Error(`[sale open] event read failed: ${error.message}`)
  }
  return (data as SaleOpenEvent | null) ?? null
}

/**
 * Addresses that asked to be warned for this event. They get the transactional opening mail when the event
 * flips to on sale (notifyEventOpening), so the marketing mail skips them: nobody receives both.
 */
async function loadOpeningNotificationEmails(eventId: string): Promise<Set<string>> {
  const emails = new Set<string>()
  for (let from = 0; ; from += NOTIFICATIONS_PAGE_SIZE) {
    const { data, error } = await supabaseAdmin()
      .from('event_opening_notifications')
      .select('email')
      .eq('event_id', eventId)
      .order('id')
      .range(from, from + NOTIFICATIONS_PAGE_SIZE - 1)
    if (error) {
      throw new Error(`[sale open] opening notifications read failed: ${error.message}`)
    }
    const page = (data ?? []) as Array<{ email: string | null }>
    for (const row of page) {
      if (row.email) emails.add(row.email.trim().toLowerCase())
    }
    if (page.length < NOTIFICATIONS_PAGE_SIZE) return emails
  }
}

export interface SaleOpenAudience {
  recipients: CampaignRecipient[]
  skippedForOpeningMail: number
}

export async function resolveSaleOpenAudience(event: SaleOpenEvent): Promise<SaleOpenAudience> {
  const fullAudience = await resolveAudience({ listSlugs: AUDIENCE_LIST_SLUGS })
  const alreadyWarned = await loadOpeningNotificationEmails(event.id)
  const recipients = fullAudience.filter((recipient) => !alreadyWarned.has(recipient.email.trim().toLowerCase()))
  return { recipients, skippedForOpeningMail: fullAudience.length - recipients.length }
}

export async function buildSaleOpenMailContent(event: SaleOpenEvent, now: Date): Promise<SaleOpenContent> {
  const tshirtOffer = await loadTshirtOffer(supabaseAdmin(), event)
  return buildSaleOpenContent(event, tshirtOffer, getEmailAssetsBaseUrl(), now)
}

async function buildMessage(content: SaleOpenContent, recipient: CampaignRecipient, subject = content.subject) {
  const unsubscribeUrl = generateMarketingUnsubscribeUrl({ email: recipient.email, userId: recipient.userId })
  const html = await renderEmail(SaleOpenEmail({ firstName: recipient.firstName, content, unsubscribeUrl }))
  return { to: recipient.email, subject, html, unsubscribeUrl }
}

/** One copy to one address, subject prefixed `[TEST]`. Nothing is written to the campaign ledger. */
export async function sendSaleOpenTest(event: SaleOpenEvent, email: string, now: Date) {
  const content = await buildSaleOpenMailContent(event, now)
  return deliverMarketingMail(await buildMessage(content, { email }, `[TEST] ${content.subject}`))
}

/** Sends to the audience, resuming the event's campaign: addresses already mailed are skipped. */
export async function sendSaleOpenCampaign(
  event: SaleOpenEvent,
  audience: SaleOpenAudience,
  now: Date,
): Promise<CampaignReport> {
  const content = await buildSaleOpenMailContent(event, now)
  return runCampaign({
    campaignKey: saleOpenCampaignKey(event),
    provider: getMarketingTransportName(),
    recipients: audience.recipients,
    budgetMs: SALE_OPEN_SEND_BUDGET_MS,
    send: async (recipient) => deliverMarketingMail(await buildMessage(content, recipient)),
  })
}
