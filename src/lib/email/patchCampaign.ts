/**
 * Server side of the Christmas patch mail, sent from the admin page (`/api/admin/emails/patch-offer`).
 * One campaign key: a rerun resumes it and never mails an address twice. Remove with lib/patchOffer.
 */
import { resolveAudience } from '@/lib/email/audience'
import { runCampaign, type CampaignRecipient, type CampaignReport } from '@/lib/email/campaign'
import { PATCH_CAMPAIGN_HTML, PATCH_CAMPAIGN_SUBJECT, PATCH_CAMPAIGN_TEXT } from '@/lib/email/patchCampaignContent'
import { deliverMarketingMail, MARKETING_PROVIDER } from '@/lib/email/transport'
import { generateMarketingUnsubscribeUrl } from '@/lib/email/unsubscribe'

export const PATCH_CAMPAIGN_KEY = 'patch-offer:noel-2026'
/** About a thousand addresses at 14 per second; a rerun resumes whatever the budget leaves. */
const SEND_BUDGET_MS = 240_000

export const resolvePatchAudience = () => resolveAudience({ listSlugs: ['events-announcements'] })

export function buildPatchMessage(recipient: CampaignRecipient, subject = PATCH_CAMPAIGN_SUBJECT) {
  const unsubscribeUrl = generateMarketingUnsubscribeUrl({ email: recipient.email, userId: recipient.userId })
  const fill = (template: string) => template.replaceAll('{{UNSUBSCRIBE_URL}}', unsubscribeUrl)
  return { to: recipient.email, subject, html: fill(PATCH_CAMPAIGN_HTML), text: fill(PATCH_CAMPAIGN_TEXT), unsubscribeUrl }
}

/** One copy to one address, subject prefixed `[TEST]`. Nothing is written to the campaign ledger. */
export const sendPatchTest = (email: string) =>
  deliverMarketingMail(buildPatchMessage({ email }, `[TEST] ${PATCH_CAMPAIGN_SUBJECT}`))

export const sendPatchCampaign = (recipients: CampaignRecipient[]): Promise<CampaignReport> =>
  runCampaign({
    campaignKey: PATCH_CAMPAIGN_KEY,
    provider: MARKETING_PROVIDER,
    recipients,
    budgetMs: SEND_BUDGET_MS,
    send: async (recipient) => deliverMarketingMail(buildPatchMessage(recipient)),
  })
