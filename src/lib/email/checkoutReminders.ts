import { sendCheckoutReminderEmail } from '@/lib/email'
import { filterSuppressed } from '@/lib/email/suppression'
import { isEventOpenForRegistration } from '@/lib/events/registrationStatus'
import { reminderPurgeBefore, reminderResumeUrl } from '@/lib/checkout/reminder'
import { captureException } from '@/lib/sentry'
import { supabaseAdmin } from '@/lib/supabase/server'

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://overbound-race.com'
const BATCH_SIZE = 200

/** Registrations keep the address as typed: compare case-insensitively, without LIKE wildcards. */
const escapeLike = (value: string) => value.replace(/[\\%_]/g, '\\$&')

interface DueReminder {
  id: string
  email: string
  ticket_id: string | null
  event: { id: string; title: string; slug: string; date: string; sales_start: string | null; status: string } | null
}

/**
 * Sends the one reminder each visitor asked for. A request is skipped, and never retried, when the
 * visitor registered in the meantime, the event closed, or the address is suppressed.
 * `sent_at` is the claim: it is taken before the send and given back if the send fails.
 */
export async function sendCheckoutReminders(now: Date = new Date()): Promise<number> {
  try {
    const admin = supabaseAdmin()

    await admin.from('checkout_reminders').delete().lt('created_at', reminderPurgeBefore(now).toISOString())

    const { data, error } = await admin
      .from('checkout_reminders')
      .select('id, email, ticket_id, event:events(id, title, slug, date, sales_start, status)')
      .is('sent_at', null)
      .lte('send_after', now.toISOString())
      .limit(BATCH_SIZE)
    if (error) throw error

    const due = ((data ?? []) as unknown as Array<Omit<DueReminder, 'event'> & { event: DueReminder['event'] | DueReminder['event'][] }>).map(
      (row): DueReminder => ({ ...row, event: Array.isArray(row.event) ? (row.event[0] ?? null) : row.event }),
    )
    if (due.length === 0) return 0

    const reachable = new Set((await filterSuppressed(due)).map((row) => row.id))
    const handled = async (id: string) => {
      await admin.from('checkout_reminders').update({ sent_at: now.toISOString() }).eq('id', id).is('sent_at', null)
    }

    let sent = 0
    for (const reminder of due) {
      const { event } = reminder
      if (!event || !reachable.has(reminder.id) || !isEventOpenForRegistration(event)) {
        await handled(reminder.id)
        continue
      }

      const { data: registered } = await admin
        .from('registrations')
        .select('id')
        .eq('event_id', event.id)
        .ilike('email', escapeLike(reminder.email))
        .is('cancelled_at', null)
        .limit(1)
      if ((registered ?? []).length > 0) {
        await handled(reminder.id)
        continue
      }

      const { data: claimed } = await admin
        .from('checkout_reminders')
        .update({ sent_at: now.toISOString() })
        .eq('id', reminder.id)
        .is('sent_at', null)
        .select('id')
      if ((claimed ?? []).length === 0) continue

      try {
        const result = await sendCheckoutReminderEmail({
          to: reminder.email,
          eventTitle: event.title,
          resumeUrl: reminderResumeUrl({ siteUrl: SITE_URL, eventSlug: event.slug, ticketId: reminder.ticket_id }),
        })
        if (result.error) throw new Error(result.error.message)
        sent += 1
      } catch (sendError) {
        await admin.from('checkout_reminders').update({ sent_at: null }).eq('id', reminder.id)
        captureException(sendError instanceof Error ? sendError : new Error(String(sendError)), { job: 'checkout-reminders', reminderId: reminder.id })
      }
    }
    return sent
  } catch (error) {
    captureException(error instanceof Error ? error : new Error(JSON.stringify(error)), { job: 'checkout-reminders' })
    return 0
  }
}
