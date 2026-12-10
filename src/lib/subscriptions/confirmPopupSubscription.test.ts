import { describe, expect, it, vi } from 'vitest'
import { confirmPopupSubscription } from './confirmPopupSubscription'

const DATA = { email: 'runner@example.com', firstName: 'Alex', promotionId: '11111111-1111-4111-8111-111111111111' }
const LISTS = [
  { id: 'list-events', slug: 'events-announcements' },
  { id: 'list-partners', slug: 'partners-offers' },
  { id: 'list-news', slug: 'news-blog' },
]

const adminWith = (existingListIds: string[]) => {
  const insert = vi.fn().mockResolvedValue({ error: null })
  const chain = (result: unknown) => {
    const handle: Record<string, unknown> = {}
    for (const name of ['select', 'eq', 'in']) handle[name] = vi.fn(() => handle)
    handle.then = (onFulfilled: (value: unknown) => unknown) => Promise.resolve(result).then(onFulfilled)
    return handle
  }
  const admin = {
    from: (table: string) =>
      table === 'distribution_lists'
        ? chain({ data: LISTS, error: null })
        : { ...chain({ data: existingListIds.map((list_id) => ({ list_id })), error: null }), insert },
  }
  return { admin, insert }
}

describe('confirmPopupSubscription', () => {
  it('subscribes to the promised lists only, with the proof of consent as source', async () => {
    const { admin, insert } = adminWith([])
    const result = await confirmPopupSubscription(admin as never, DATA, new Date('2026-12-10T10:00:00Z'))

    expect(result).toEqual({ listsCount: 2, created: 2 })
    const rows = insert.mock.calls[0][0] as Array<Record<string, unknown>>
    expect(rows.map((row) => row.list_id)).toEqual(['list-events', 'list-news'])
    expect(rows[0]).toMatchObject({ email: 'runner@example.com', subscribed: true, source: `popup-${DATA.promotionId}`, user_id: null })
  })

  it('leaves existing subscriptions alone, so a second click changes nothing', async () => {
    const { admin, insert } = adminWith(['list-events', 'list-news'])
    expect(await confirmPopupSubscription(admin as never, DATA)).toEqual({ listsCount: 2, created: 0 })
    expect(insert).not.toHaveBeenCalled()
  })
})
