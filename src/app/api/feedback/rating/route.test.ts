import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const USER = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const EVENT = '33333333-3333-4333-8333-333333333333'

const state = vi.hoisted(() => ({ userId: null as string | null, writes: 0 }))

vi.mock('@/lib/sentry', () => ({ captureException: vi.fn() }))
vi.mock('@/lib/rateLimit', () => ({ getClientIp: () => 'ip', rateLimit: () => ({ allowed: true }) }))
vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServer: async () => ({
    auth: { getUser: async () => ({ data: { user: state.userId ? { id: state.userId } : null } }) },
    from: () => ({
      select: () => ({ eq: () => ({ eq: () => ({ single: async () => ({ data: null, error: { code: 'PGRST116' } }) }) }) }),
      insert: async () => { state.writes += 1; return { error: null } },
      update: () => ({ eq: async () => { state.writes += 1; return { error: null } } }),
    }),
  }),
}))

import { POST } from './route'

const post = (body: unknown) =>
  POST(new NextRequest('http://localhost/api/feedback/rating', { method: 'POST', body: JSON.stringify(body) }))

describe('POST /api/feedback/rating', () => {
  beforeEach(() => { state.userId = null; state.writes = 0 })

  it('saves the rating of the signed-in account', async () => {
    state.userId = USER
    expect((await post({ userId: USER, eventId: EVENT, rating: 9 })).status).toBe(200)
    expect(state.writes).toBe(1)
  })

  it('refuses a visitor who is not signed in', async () => {
    expect((await post({ userId: USER, eventId: EVENT, rating: 9 })).status).toBe(401)
    expect(state.writes).toBe(0)
  })

  it('refuses a rating written for another account', async () => {
    state.userId = USER
    expect((await post({ userId: OTHER, eventId: EVENT, rating: 1 })).status).toBe(403)
    expect(state.writes).toBe(0)
  })

  it('refuses malformed ids and out-of-range ratings', async () => {
    state.userId = USER
    expect((await post({ userId: USER, eventId: "x'--", rating: 9 })).status).toBe(400)
    expect((await post({ userId: USER, eventId: EVENT, rating: 11 })).status).toBe(400)
    expect((await post({ userId: USER, eventId: EVENT, rating: 2.5 })).status).toBe(400)
  })
})
