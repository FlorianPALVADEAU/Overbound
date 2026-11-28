import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sendMock, filterSuppressedMock, supabaseAdminMock } = vi.hoisted(() => ({
  sendMock: vi.fn(),
  filterSuppressedMock: vi.fn(),
  supabaseAdminMock: vi.fn(),
}))
vi.mock('@/lib/email', () => ({ sendCheckoutReminderEmail: sendMock }))
vi.mock('@/lib/email/suppression', () => ({ filterSuppressed: filterSuppressedMock }))
vi.mock('@/lib/supabase/server', () => ({ supabaseAdmin: supabaseAdminMock }))
vi.mock('@/lib/sentry', () => ({ captureException: vi.fn() }))

import { sendCheckoutReminders } from './checkoutReminders'

const NOW = new Date('2026-12-01T10:00:00Z')
const OPEN_EVENT = { id: 'ev1', title: 'Ultra', slug: 'ultra', date: '2027-04-24T08:00:00Z', sales_start: null, status: 'on_sale' }
const dueRow = (overrides: Record<string, unknown> = {}) => ({ id: 'r1', email: 'a@b.fr', ticket_id: 't1', event: OPEN_EVENT, ...overrides })

/** A tiny chain-recording fake: every call on a table is logged, selects resolve with the given rows. */
const fakeDb = (options: { due: unknown[]; registered?: unknown[]; claimed?: unknown[] }) => {
  const updates: Array<Record<string, unknown>> = []
  const chain = (result: unknown, onUpdate?: Record<string, unknown>): Record<string, unknown> => {
    const proxy: Record<string, unknown> = new Proxy(
      {},
      {
        get: (_target, prop) => {
          if (prop === 'then') return (resolve: (value: unknown) => void) => resolve(result)
          return () => proxy
        },
      },
    )
    if (onUpdate) updates.push(onUpdate)
    return proxy
  }
  supabaseAdminMock.mockReturnValue({
    from: (table: string) => ({
      delete: () => chain({ error: null }),
      update: (values: Record<string, unknown>) => chain({ data: options.claimed ?? [{ id: 'r1' }], error: null }, values),
      select: () => chain(table === 'registrations' ? { data: options.registered ?? [], error: null } : { data: options.due, error: null }),
    }),
  })
  return updates
}

describe('sendCheckoutReminders', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sendMock.mockResolvedValue({ error: null })
    filterSuppressedMock.mockImplementation(async (rows: unknown[]) => rows)
  })

  it('sends the reminder once with the resume link', async () => {
    fakeDb({ due: [dueRow()] })
    expect(await sendCheckoutReminders(NOW)).toBe(1)
    expect(sendMock).toHaveBeenCalledWith({ to: 'a@b.fr', eventTitle: 'Ultra', resumeUrl: expect.stringContaining('/events/ultra/register?ticket=t1') })
  })

  it('sends nothing when the visitor registered in the meantime, and marks the request handled', async () => {
    const updates = fakeDb({ due: [dueRow()], registered: [{ id: 'reg' }] })
    expect(await sendCheckoutReminders(NOW)).toBe(0)
    expect(sendMock).not.toHaveBeenCalled()
    expect(updates).toContainEqual({ sent_at: NOW.toISOString() })
  })

  it('sends nothing to a suppressed address or for a closed event', async () => {
    fakeDb({ due: [dueRow()] })
    filterSuppressedMock.mockResolvedValue([])
    expect(await sendCheckoutReminders(NOW)).toBe(0)
    fakeDb({ due: [dueRow({ event: { ...OPEN_EVENT, status: 'draft' } })] })
    expect(await sendCheckoutReminders(NOW)).toBe(0)
    expect(sendMock).not.toHaveBeenCalled()
  })

  it('gives the claim back when the send fails, so the next run retries', async () => {
    sendMock.mockRejectedValue(new Error('resend down'))
    const updates = fakeDb({ due: [dueRow()] })
    expect(await sendCheckoutReminders(NOW)).toBe(0)
    expect(updates).toContainEqual({ sent_at: null })
  })

  it('does not send when another run already claimed the request', async () => {
    fakeDb({ due: [dueRow()], claimed: [] })
    expect(await sendCheckoutReminders(NOW)).toBe(0)
    expect(sendMock).not.toHaveBeenCalled()
  })
})
