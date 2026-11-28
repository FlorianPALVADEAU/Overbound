import { z } from 'zod'

/** Hours between the request and the one reminder email. */
export const REMINDER_DELAY_HOURS = 2

/** Days a request is kept. The row outlives the send so a second request for the same event cannot trigger a second email. */
export const REMINDER_RETENTION_DAYS = 30

/**
 * The sentence shown next to the button. It is stored with each request as the proof of what
 * the visitor agreed to: change the wording, and the stored proof changes with it.
 */
export const REMINDER_CONSENT_TEXT =
  'Je demande un seul email pour reprendre mon inscription. Aucune autre communication, mon adresse est supprimée sous 30 jours.'

export const reminderRequestSchema = z.object({
  eventId: z.string().uuid(),
  ticketId: z.string().uuid().nullable().optional(),
  email: z.string().trim().toLowerCase().email().max(254),
})

export type ReminderRequest = z.infer<typeof reminderRequestSchema>

export const reminderSendAfter = (now: Date): Date => new Date(now.getTime() + REMINDER_DELAY_HOURS * 3_600_000)

export const reminderPurgeBefore = (now: Date): Date => new Date(now.getTime() - REMINDER_RETENTION_DAYS * 86_400_000)

/** Where the email sends the visitor back: the checkout of the event, the ticket preselected when known. */
export const reminderResumeUrl = (input: { siteUrl: string; eventSlug: string; ticketId: string | null }): string => {
  const base = `${input.siteUrl.replace(/\/+$/, '')}/events/${encodeURIComponent(input.eventSlug)}/register`
  return input.ticketId ? `${base}?ticket=${encodeURIComponent(input.ticketId)}` : base
}
