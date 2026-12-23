import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { PARENTAL_AUTHORIZATION_PDF_PATH } from '@/constants/registration'
import TicketEmail from '@/emails/TicketEmail'
import OnboardingEmail from '@/emails/OnboardingEmail'
import ProfileCompletionReminderEmail from '@/emails/ProfileCompletionReminderEmail'
import EventPrepEmail from '@/emails/EventPrepEmail'
import PostEventThankYouEmail from '@/emails/PostEventThankYouEmail'
import NewEventAnnouncementEmail from '@/emails/NewEventAnnouncementEmail'
import EventOpeningEmail from '@/emails/EventOpeningEmail'
import PriceChangeReminderEmail from '@/emails/PriceChangeReminderEmail'
import PromoCampaignEmail from '@/emails/PromoCampaignEmail'
import InactiveUserEmail from '@/emails/InactiveUserEmail'
import AbandonedCheckoutEmail from '@/emails/AbandonedCheckoutEmail'
import CheckoutReminderEmail from '@/emails/CheckoutReminderEmail'
import ReceiptEmail from '@/emails/ReceiptEmail'
import { EventUpdateEmail } from '@/emails/EventUpdateEmail'
import AdminDigestEmail from '@/emails/AdminDigestEmail'
import VolunteerRecruitmentEmail from '@/emails/VolunteerRecruitmentEmail'
import VolunteerAssignmentEmail from '@/emails/VolunteerAssignmentEmail'
import VolunteerApplicationEmail from '@/emails/VolunteerApplicationEmail'
import VolunteerApplicationConfirmationEmail from '@/emails/VolunteerApplicationConfirmationEmail'
import SupportContactEmail from '@/emails/SupportContactEmail'
import SupportContactConfirmationEmail from '@/emails/SupportContactConfirmationEmail'
import B2bQuoteRequestEmail from '@/emails/B2bQuoteRequestEmail'
import B2bQuoteConfirmationEmail from '@/emails/B2bQuoteConfirmationEmail'
import PopupSubscribeConfirmationEmail from '@/emails/PopupSubscribeConfirmationEmail'
import PopupSubscribeConfirmationRequestEmail from '@/emails/PopupSubscribeConfirmationRequestEmail'
import LuckyWheelRewardEmail from '@/emails/LuckyWheelRewardEmail'
import LuckyWheelReminderEmail from '@/emails/LuckyWheelReminderEmail'
import { TransferHandedOverEmail, TransferReceivedEmail } from '@/emails/TicketTransferEmail'
import { FlexibleRefundEmail } from '@/emails/TicketRefundEmail'
import { renderEmail } from '@/lib/email/render'
import type { ReceiptLine, ReceiptParticipant } from '@/lib/email/receiptBreakdown'
import { deliverMarketingMail, type SendResult } from '@/lib/email/transport'
import { generateMarketingUnsubscribeUrl } from '@/lib/email/unsubscribe'
import { sendTransactionalEmail } from '@/lib/email/transport/transactional'

const UNFORMAL_FROM = 'Florian d\'Overbound <no-reply@overbound-race.com>'
const FORMAL_FROM = 'Overbound <no-reply@overbound-race.com>'

export async function sendTicketEmail(params: {
  to: string
  participantName: string
  eventTitle: string
  eventDate: string
  eventLocation: string
  ticketName: string
  startTime?: string | null
  waveIndex?: number | null
  bibNumber?: number | null
  qrUrl: string
  manageUrl: string
  isMinor?: boolean
  patchOffered?: boolean
  /** Representative of a minor, who gets a copy of the ticket. */
  cc?: string
}) {
  const html = await renderEmail(TicketEmail(params))
  const attachments = params.isMinor ? [await parentalAuthorizationAttachment()] : undefined

  return sendTransactionalEmail({
    from: UNFORMAL_FROM,
    replyTo: SUPPORT_REPLY_TO,
    to: params.to,
    ...(params.cc ? { cc: params.cc } : {}),
    subject: `Ton billet — ${params.eventTitle}`,
    html,
    attachments,
  })
}

/** Parental authorization form, attached to minor ticket emails. Read from public/ like the OG route does. */
async function parentalAuthorizationAttachment() {
  const file = await readFile(path.join(process.cwd(), 'public', PARENTAL_AUTHORIZATION_PDF_PATH))
  return {
    filename: 'autorisation-parentale.pdf',
    content: file.toString('base64'),
    contentType: 'application/pdf',
  }
}

export async function sendReceiptEmail(params: {
  to: string
  firstName?: string | null
  invoiceNumber: string
  invoiceDate: string
  eventName: string
  /** Flat list of lines, for an order without per-participant detail. */
  items?: ReceiptLine[]
  /** Per-participant detail; takes precedence over `items`. */
  participants?: ReceiptParticipant[]
  /** Lines that belong to the order, not to one participant. */
  orderLines?: ReceiptLine[]
  subtotal: number
  discount?: number
  discountLabel?: string
  tax?: number
  total: number
  currency?: string
  paymentMethod: string
  billingAddress?: string
  invoiceUrl?: string
}) {
  const html = await renderEmail(ReceiptEmail(params))

  return sendTransactionalEmail({
    from: FORMAL_FROM,
    replyTo: SUPPORT_REPLY_TO,
    to: params.to,
    subject: `Reçu de paiement — ${params.eventName}`,
    html,
  })
}

export async function sendOnboardingEmail(params: {
  to: string
  firstName?: string | null
  accountUrl: string
  eventsUrl: string
  blogUrl: string
}) {
  const html = await renderEmail(OnboardingEmail(params))

  return sendTransactionalEmail({
    from: UNFORMAL_FROM,
    replyTo: SUPPORT_REPLY_TO,
    to: params.to,
    subject: 'Bienvenue !',
    html,
  })
}

export async function sendProfileCompletionReminderEmail(params: {
  to: string
  firstName?: string | null
  accountUrl: string
  missingFields: string[]
}) {
  const html = await renderEmail(ProfileCompletionReminderEmail(params))

  return sendTransactionalEmail({
    from: UNFORMAL_FROM,
    replyTo: SUPPORT_REPLY_TO,
    to: params.to,
    subject: 'Complète ton profil',
    html,
  })
}

export async function sendEventPrepEmail(params: {
  to: string
  participantName: string
  eventTitle: string
  eventDate: string
  eventLocation: string
  weeksRemaining: number
  checklist: string[]
  trainingUrl: string
}) {
  const weeksLabel =
    params.weeksRemaining === 0
      ? "C'est presque l'heure !"
      : `${params.weeksRemaining} semaine${params.weeksRemaining > 1 ? 's' : ''} avant ${params.eventTitle}`

  const html = await renderEmail(EventPrepEmail(params))

  return sendTransactionalEmail({
    from: UNFORMAL_FROM,
    replyTo: SUPPORT_REPLY_TO,
    to: params.to,
    subject: `${weeksLabel}`,
    html,
  })
}

export async function sendPostEventThankYouEmail(params: {
  to: string
  participantName: string
  eventTitle: string
  eventId: string
  userId: string
  photosUrl?: string | null
  feedbackUrl: string
  nextEventUrl: string
}) {
  const html = await renderEmail(PostEventThankYouEmail(params))

  return sendTransactionalEmail({
    from: FORMAL_FROM,
    replyTo: SUPPORT_REPLY_TO,
    to: params.to,
    subject: `Merci pour ${params.eventTitle}`,
    html,
  })
}

export async function sendSupportContactEmail(params: {
  to: string
  requesterName: string
  requesterEmail: string
  reason?: string
  message: string
  submittedAt: string
  attachment?: {
    filename: string
    content: string
    contentType: string
  } | null
}) {
  const html = await renderEmail(
    SupportContactEmail({
      fullName: params.requesterName,
      email: params.requesterEmail,
      reason: params.reason,
      message: params.message,
      submittedAt: params.submittedAt,
      hasAttachment: Boolean(params.attachment),
    }),
  )

  return sendTransactionalEmail({
    from: UNFORMAL_FROM,
    to: params.to,
    replyTo: params.requesterEmail,
    subject: `Support Overbound — ${params.reason || 'Nouvelle demande'}`,
    html,
    attachments: params.attachment
      ? [
          {
            filename: params.attachment.filename,
            content: params.attachment.content,
            contentType: params.attachment.contentType,
          },
        ]
      : undefined,
  })
}

export async function sendB2bQuoteRequestEmail(params: {
  to: string
  replyTo: string
  companyName: string
  fullName: string
  phone?: string | null
  teamSizeLabel: string
  projectTypeLabel: string
  message?: string | null
  utmSummary?: string | null
  submittedAt: string
}) {
  const html = await renderEmail(B2bQuoteRequestEmail({ ...params, email: params.replyTo }))

  return sendTransactionalEmail({
    from: UNFORMAL_FROM,
    to: params.to,
    replyTo: params.replyTo,
    subject: `Devis entreprise : ${params.companyName}`,
    html,
  })
}

export async function sendB2bQuoteConfirmationEmail(params: {
  to: string
  contactName: string
  companyName: string
  teamSizeLabel: string
  projectTypeLabel: string
  editionWindow?: string
  editionStatus?: string
}) {
  const html = await renderEmail(B2bQuoteConfirmationEmail(params))

  return sendTransactionalEmail({
    from: UNFORMAL_FROM,
    to: params.to,
    replyTo: SUPPORT_REPLY_TO,
    subject: 'Votre demande de devis Overbound',
    html,
  })
}

export async function sendSupportContactConfirmationEmail(params: {
  to: string
  requesterName: string
  reason?: string
  message: string
  submittedAt: string
}) {
  const html = await renderEmail(
    SupportContactConfirmationEmail({
      fullName: params.requesterName,
      reason: params.reason,
      message: params.message,
      submittedAt: params.submittedAt,
    }),
  )

  return sendTransactionalEmail({
    from: UNFORMAL_FROM,
    replyTo: SUPPORT_REPLY_TO,
    to: params.to,
    subject: 'Nous avons bien reçu ta demande',
    html,
  })
}

export async function sendNewEventAnnouncementEmail(params: {
  to: string
  firstName?: string | null
  userId?: string
  eventTitle: string
  eventDate: string
  eventLocation: string
  eventUrl: string
  highlight?: string | null
}): Promise<SendResult> {
  const unsubscribeUrl = generateMarketingUnsubscribeUrl({ email: params.to, userId: params.userId })
  const html = await renderEmail(NewEventAnnouncementEmail({ ...params, unsubscribeUrl }))

  return deliverMarketingMail({
    to: params.to,
    subject: `Nouveau : ${params.eventTitle}`,
    html,
    unsubscribeUrl,
  })
}

export async function sendEventOpeningEmail(params: {
  to: string
  firstName?: string | null
  userId?: string
  eventTitle: string
  eventDate: string
  eventLocation: string
  eventUrl: string
  heroImageUrl?: string
  offerTitle?: string
  offerDescription?: string
}) {
  const { generateUnsubscribeUrl } = await import('@/lib/email/unsubscribe')
  const unsubscribeUrl = params.userId
    ? generateUnsubscribeUrl(params.userId, params.to)
    : undefined

  const html = await renderEmail(EventOpeningEmail(params))

  return sendTransactionalEmail({
    from: UNFORMAL_FROM,
    replyTo: SUPPORT_REPLY_TO,
    to: params.to,
    subject: `Inscriptions ouvertes — ${params.eventTitle}`,
    html,
    headers: unsubscribeUrl
      ? {
          'List-Unsubscribe': `<${unsubscribeUrl}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        }
      : undefined,
  })
}

export async function sendPriceChangeReminderEmail(params: {
  to: string
  firstName?: string | null
  userId?: string
  eventTitle: string
  eventDate: string
  deadlineLabel: string
  eventUrl: string
  currentPriceLabel: string
  nextPriceLabel?: string | null
}): Promise<SendResult> {
  const unsubscribeUrl = generateMarketingUnsubscribeUrl({ email: params.to, userId: params.userId })
  const html = await renderEmail(PriceChangeReminderEmail({ ...params, unsubscribeUrl }))

  return deliverMarketingMail({
    to: params.to,
    subject: `Dernier rappel — tarif ${params.eventTitle}`,
    html,
    unsubscribeUrl,
  })
}

export async function sendPromoCampaignEmail(params: {
  to: string
  firstName?: string | null
  userId?: string
  title: string
  message: string
  ctaLabel: string
  ctaUrl: string
  promoCode?: string | null
  promoDetails?: string | null
}): Promise<SendResult> {
  const unsubscribeUrl = generateMarketingUnsubscribeUrl({ email: params.to, userId: params.userId })
  const html = await renderEmail(PromoCampaignEmail({ ...params, unsubscribeUrl }))

  return deliverMarketingMail({
    to: params.to,
    subject: params.title,
    html,
    unsubscribeUrl,
  })
}

export async function sendInactiveUserEmail(params: {
  to: string
  firstName?: string | null
  userId?: string
  lastEventTitle?: string | null
  eventsUrl: string
  highlightEventTitle?: string | null
  highlightEventUrl?: string | null
}) {
  const { generateUnsubscribeUrl } = await import('@/lib/email/unsubscribe')
  const unsubscribeUrl = params.userId
    ? generateUnsubscribeUrl(params.userId, params.to)
    : undefined

  const html = await renderEmail(InactiveUserEmail({ ...params, unsubscribeUrl }))

  return sendTransactionalEmail({
    from: UNFORMAL_FROM,
    replyTo: SUPPORT_REPLY_TO,
    to: params.to,
    subject: 'On repart ensemble ? 🏁',
    html,
    headers: unsubscribeUrl
      ? {
          'List-Unsubscribe': `<${unsubscribeUrl}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        }
      : undefined,
  })
}

export async function sendAbandonedCheckoutEmail(params: {
  to: string
  firstName?: string | null
  eventTitle: string
  ticketName?: string | null
  resumeUrl: string
  incentive?: string | null
}) {
  const html = await renderEmail(AbandonedCheckoutEmail(params))

  return sendTransactionalEmail({
    from: UNFORMAL_FROM,
    replyTo: SUPPORT_REPLY_TO,
    to: params.to,
    subject: `Ton inscription à ${params.eventTitle} est presque terminée`,
    html,
  })
}

/** The single reminder a visitor requested from the checkout (transactional: no list, no consent to marketing). */
export async function sendCheckoutReminderEmail(params: { to: string; eventTitle: string; resumeUrl: string }) {
  const html = await renderEmail(CheckoutReminderEmail({ eventTitle: params.eventTitle, resumeUrl: params.resumeUrl }))

  return sendTransactionalEmail({
    from: UNFORMAL_FROM,
    replyTo: SUPPORT_REPLY_TO,
    to: params.to,
    subject: `Reprends ton inscription à ${params.eventTitle}`,
    html,
  })
}

export async function sendEventUpdateEmail(params: {
  to: string
  participantName?: string | null
  eventTitle: string
  previousDate?: string | null
  newDate?: string | null
  previousLocation?: string | null
  newLocation?: string | null
  statusMessage?: string | null
  manageUrl: string
}) {
  const html = await renderEmail(EventUpdateEmail(params))

  return sendTransactionalEmail({
    from: FORMAL_FROM,
    replyTo: SUPPORT_REPLY_TO,
    to: params.to,
    subject: `Mise à jour — ${params.eventTitle}`,
    html,
  })
}

export async function sendAdminDigestEmail(params: {
  to: string
  periodLabel: string
  totalActions: number
  totalErrors: number
  items: Array<{
    timestamp: string
    summary: string
    statusCode: number | null
    userEmail?: string | null
    actionType?: string | null
    path: string
    durationMs?: number | null
  }>
  logsUrl: string
}) {
  const html = await renderEmail(AdminDigestEmail(params))

  return sendTransactionalEmail({
    from: FORMAL_FROM,
    replyTo: SUPPORT_REPLY_TO,
    to: params.to,
    subject: `Digest admin — ${params.periodLabel}`,
    html,
  })
}

export async function sendVolunteerRecruitmentEmail(params: {
  to: string
  firstName?: string | null
  headlineEvent: {
    id: string
    title: string
    date: string
    location: string
    checkinWindow?: string | null
  }
  otherEvents?: {
    id: string
    title: string
    date: string
    location: string
    checkinWindow?: string | null
  }[]
  callToActionUrl: string
}) {
  const html = await renderEmail(VolunteerRecruitmentEmail(params))

  return sendTransactionalEmail({
    from: UNFORMAL_FROM,
    replyTo: SUPPORT_REPLY_TO,
    to: params.to,
    subject: `Bénévole sur ${params.headlineEvent.title} : inscription offerte`,
    html,
  })
}

export async function sendVolunteerAssignmentEmail(params: {
  to: string
  firstName?: string | null
  eventTitle: string
  eventDate: string
  eventLocation: string
  shiftStart: string
  shiftEnd: string
  arrivalInstructions?: string | null
  contactEmail?: string | null
  contactPhone?: string | null
  checkinUrl: string
}) {
  const html = await renderEmail(VolunteerAssignmentEmail(params))

  return sendTransactionalEmail({
    from: UNFORMAL_FROM,
    replyTo: SUPPORT_REPLY_TO,
    to: params.to,
    subject: `Ta mission bénévole — ${params.eventTitle}`,
    html,
  })
}

export async function sendVolunteerApplicationEmail(params: {
  to: string
  applicantName: string
  applicantEmail: string
  phone?: string | null
  preferredMission: string
  availability: string
  experience?: string | null
  motivations?: string | null
  submittedAt: string
  event?: {
    id: string | null
    title: string | null
    date: string | null
    location: string | null
  } | null
}) {
  const html = await renderEmail(VolunteerApplicationEmail(params))

  return sendTransactionalEmail({
    from: FORMAL_FROM,
    to: params.to,
    subject: `Nouvelle candidature bénévole — ${params.applicantName}`,
    html,
    replyTo: params.applicantEmail,
  })
}

export async function sendVolunteerApplicationConfirmationEmail(params: {
  to: string
  applicantName: string
  preferredMission: string
  submittedAt: string
  event?: {
    id: string | null
    title: string | null
    date: string | null
    location: string | null
  } | null
}) {
  const html = await renderEmail(VolunteerApplicationConfirmationEmail(params))

  return sendTransactionalEmail({
    from: UNFORMAL_FROM,
    replyTo: SUPPORT_REPLY_TO,
    to: params.to,
    subject: 'On a bien reçu ta candidature bénévole',
    html,
  })
}

/** Double opt-in: the sign-up only counts once the owner of the address clicks `confirmUrl`. */
export async function sendPopupSubscribeConfirmationRequestEmail(params: {
  to: string
  firstName?: string | null
  confirmUrl: string
}) {
  const html = await renderEmail(PopupSubscribeConfirmationRequestEmail(params))

  return sendTransactionalEmail({
    from: UNFORMAL_FROM,
    replyTo: SUPPORT_REPLY_TO,
    to: params.to,
    subject: 'Confirme ton inscription à la newsletter Overbound',
    html,
  })
}

export async function sendPopupSubscribeConfirmationEmail(params: {
  to: string
  firstName?: string | null
  userId?: string
  eventsUrl: string
  blogUrl: string
}) {
  const html = await renderEmail(PopupSubscribeConfirmationEmail(params))

  return sendTransactionalEmail({
    from: UNFORMAL_FROM,
    replyTo: SUPPORT_REPLY_TO,
    to: params.to,
    subject: 'Bienvenue dans la communauté Overbound !',
    html,
  })
}

// FDR-0014 §11: sent immediately after a winning spin.
export async function sendLuckyWheelRewardEmail(params: {
  to: string
  rewardName: string
  promoCode: string | null
  expiresAtLabel: string
  registerUrl: string
}) {
  const html = await renderEmail(
    LuckyWheelRewardEmail({
      rewardName: params.rewardName,
      promoCode: params.promoCode,
      expiresAtLabel: params.expiresAtLabel,
      registerUrl: params.registerUrl,
    }),
  )

  return sendTransactionalEmail({
    from: UNFORMAL_FROM,
    replyTo: SUPPORT_REPLY_TO,
    to: params.to,
    subject: `Tu as gagné : ${params.rewardName}`,
    html,
  })
}

// FDR-0014 §11: reminder sequence for an unredeemed reward. Caller is
// responsible for checking redeemed_at before each scheduled send and
// stopping the sequence immediately once set.
export async function sendLuckyWheelReminderEmail(params: {
  to: string
  rewardName: string
  expiresAtLabel: string
  registerUrl: string
  isLastChance?: boolean
}) {
  const html = await renderEmail(
    LuckyWheelReminderEmail({
      rewardName: params.rewardName,
      expiresAtLabel: params.expiresAtLabel,
      registerUrl: params.registerUrl,
      isLastChance: params.isLastChance,
    }),
  )

  return sendTransactionalEmail({
    from: UNFORMAL_FROM,
    replyTo: SUPPORT_REPLY_TO,
    to: params.to,
    subject: params.isLastChance
      ? `Dernières heures pour ${params.rewardName}`
      : `N'oublie pas : ${params.rewardName}`,
    html,
  })
}

const SUPPORT_REPLY_TO = 'contact@overbound-race.com'

/** Proof of a bib hand-over for the new holder, with a durable copy of the waiver they signed. */
export async function sendTransferReceivedEmail(params: {
  to: string
  participantName: string
  eventTitle: string
  eventDate: string
  signedAt: string
  documentVersion: string
  documentSha256: string
  waiverText: string
  accountUrl: string
}) {
  const { to, ...props } = params
  const html = await renderEmail(TransferReceivedEmail(props))
  const result = await sendTransactionalEmail({
    from: FORMAL_FROM,
    to,
    replyTo: SUPPORT_REPLY_TO,
    subject: `Ton dossard ${params.eventTitle} est à ton nom`,
    html,
  })
  if (result.error) throw new Error(result.error.message)
  return result
}

/** Tells the former holder that the bib left their account. */
export async function sendTransferHandedOverEmail(params: {
  to: string
  holderName: string
  eventTitle: string
  eventDate: string
  claimedAt: string
}) {
  const { to, ...props } = params
  const html = await renderEmail(TransferHandedOverEmail(props))
  const result = await sendTransactionalEmail({
    from: FORMAL_FROM,
    to,
    replyTo: SUPPORT_REPLY_TO,
    subject: `Ton billet ${params.eventTitle} a été récupéré`,
    html,
  })
  if (result.error) throw new Error(result.error.message)
  return result
}

/** Confirms a "billet flexible" cancellation and the amount refunded. */
export async function sendFlexibleRefundEmail(params: {
  to: string
  eventTitle: string
  eventDate: string
  amountLabel: string
  cancelledAt: string
}) {
  const { to, ...props } = params
  const html = await renderEmail(FlexibleRefundEmail(props))
  const result = await sendTransactionalEmail({
    from: FORMAL_FROM,
    to,
    replyTo: SUPPORT_REPLY_TO,
    subject: `Billet ${params.eventTitle} annulé et remboursé`,
    html,
  })
  if (result.error) throw new Error(result.error.message)
  return result
}
