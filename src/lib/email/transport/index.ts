import { sendMarketingEmail } from './ses'
import type { MarketingEmailMessage, SendResult } from './types'

/** Replies to marketing mail land in the mailbox the team reads: the sender address has none. */
export const MARKETING_REPLY_TO = 'contact@overbound-race.com'

/** Recorded in the campaign ledger next to each send. */
export const MARKETING_PROVIDER = 'ses'

/** False when SES lacks its settings: nothing must be recorded as failed then. */
export function isMarketingTransportConfigured(): boolean {
  return Boolean(process.env.AWS_REGION && process.env.SES_FROM_MARKETING && process.env.SES_CONFIGURATION_SET)
}

/** The only entry point for marketing mail. Transactional mail goes through `sendTransactionalEmail`. */
export function deliverMarketingMail(message: MarketingEmailMessage): Promise<SendResult> {
  return sendMarketingEmail({ ...message, replyTo: message.replyTo ?? MARKETING_REPLY_TO })
}

export type { MarketingEmailMessage, SendFailure, SendResult } from './types'
