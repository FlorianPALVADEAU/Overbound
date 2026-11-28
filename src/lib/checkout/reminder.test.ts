import { describe, expect, it } from 'vitest'
import {
  REMINDER_DELAY_HOURS,
  REMINDER_RETENTION_DAYS,
  reminderPurgeBefore,
  reminderRequestSchema,
  reminderResumeUrl,
  reminderSendAfter,
} from './reminder'

const EVENT_ID = '11111111-1111-4111-8111-111111111111'
const NOW = new Date('2026-12-01T10:00:00Z')

describe('reminderRequestSchema', () => {
  it('lowercases and trims the address', () => {
    const parsed = reminderRequestSchema.parse({ eventId: EVENT_ID, email: '  Florian@Example.COM ' })
    expect(parsed.email).toBe('florian@example.com')
  })

  it('refuses an invalid address, a missing event, a malformed event id', () => {
    expect(reminderRequestSchema.safeParse({ eventId: EVENT_ID, email: 'nope' }).success).toBe(false)
    expect(reminderRequestSchema.safeParse({ email: 'a@b.fr' }).success).toBe(false)
    expect(reminderRequestSchema.safeParse({ eventId: 'x', email: 'a@b.fr' }).success).toBe(false)
  })
})

describe('reminder dates', () => {
  it('sends after the delay and purges after the retention', () => {
    expect(reminderSendAfter(NOW).getTime() - NOW.getTime()).toBe(REMINDER_DELAY_HOURS * 3_600_000)
    expect(NOW.getTime() - reminderPurgeBefore(NOW).getTime()).toBe(REMINDER_RETENTION_DAYS * 86_400_000)
  })
})

describe('reminderResumeUrl', () => {
  it('preselects the ticket when known', () => {
    expect(reminderResumeUrl({ siteUrl: 'https://x.fr/', eventSlug: 'ultra', ticketId: 'abc' })).toBe('https://x.fr/events/ultra/register?ticket=abc')
  })

  it('falls back to the plain checkout', () => {
    expect(reminderResumeUrl({ siteUrl: 'https://x.fr', eventSlug: 'ultra', ticketId: null })).toBe('https://x.fr/events/ultra/register')
  })
})
