import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeAdmin } from '@/lib/ambassadors/creator/testAdmin'

const { supabaseAdminMock, requireAdminMock, decide, revise, reconcile, identities, decisionEmail } = vi.hoisted(() => ({
  revise: vi.fn(),
  supabaseAdminMock: vi.fn(),
  requireAdminMock: vi.fn(),
  decide: vi.fn(),
  reconcile: vi.fn(),
  identities: vi.fn(),
  decisionEmail: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({ supabaseAdmin: supabaseAdminMock, createSupabaseServer: vi.fn() }))
vi.mock('@/lib/logging/adminRequestLogger', () => ({ withRequestLogging: <T,>(handler: T) => handler }))
vi.mock('@/lib/auth/requireAdmin', () => ({ requireAdmin: requireAdminMock }))
vi.mock('@/lib/ambassadors/season', () => ({ loadCurrentSeason: async () => ({ season: 2027, startedAt: '2026-11-02T00:00:00Z', endsAt: null }) }))
vi.mock('@/lib/ambassadors/creator/loadCreatorRules', () => ({ loadCreatorRules: async () => ({ levels: [], recurring: null }) }))
vi.mock('@/lib/ambassadors/creator/decisions', () => ({
  decideCreatorSubmission: (...args: unknown[]) => decide(...args),
  reviseCreatorSubmission: (...args: unknown[]) => revise(...args),
}))
vi.mock('@/lib/ambassadors/creator/rewards', () => ({ reconcileCreatorRewards: (...args: unknown[]) => reconcile(...args) }))
vi.mock('@/lib/ambassadors/creator/admin', () => ({ loadAmbassadorIdentities: (...args: unknown[]) => identities(...args) }))
vi.mock('@/lib/ambassadors/creator/emails', () => ({ sendCreatorDecisionEmail: (...args: unknown[]) => decisionEmail(...args) }))

import { PATCH } from './route'

const params = { params: Promise.resolve({ id: 's1' }) }
const patch = (body: unknown) =>
  PATCH(new Request('http://x/api/admin/ambassadors/creator/submissions/s1', { method: 'PATCH', body: JSON.stringify(body) }) as never, params)
const approve = { decision: 'approve', points: 2, reason: '300 abonnés gagnés', idempotency_key: '9f8e7d6c-5b4a-4392-8170-6f5e4d3c2b1a' }
const submission = { id: 's1', ambassador_id: 'a1', program_year: 2027, kind: 'content', status: 'approved', points_awarded: 2 }

beforeEach(() => {
  vi.clearAllMocks()
  requireAdminMock.mockResolvedValue({ ok: true, user: { id: 'admin-1' } })
  identities.mockResolvedValue(new Map([['a1', { ambassadorName: 'Abby M', ambassadorEmail: 'abby@example.com', firstName: 'Abby' }]]))
  decisionEmail.mockResolvedValue(undefined)
})

describe('PATCH /api/admin/ambassadors/creator/submissions/[id]', () => {
  it('mails the ambassador the points and the rewards the decision unlocked', async () => {
    supabaseAdminMock.mockReturnValue(createFakeAdmin([{ data: [{ reward_level: 1, reward_name: 'Patch Overbound' }], error: null }]).admin)
    decide.mockResolvedValue({ ok: true, submission, replayed: false })
    reconcile.mockResolvedValue([1])

    const response = await patch(approve)
    expect(response.status).toBe(200)
    expect(decisionEmail).toHaveBeenCalledWith({ to: 'abby@example.com', firstName: 'Abby', submission, unlockedRewards: ['Patch Overbound'], revised: false })
    expect(revise).not.toHaveBeenCalled()
  })

  it('keeps the decision when the mail fails, and sends nothing on a replay', async () => {
    supabaseAdminMock.mockReturnValue(createFakeAdmin([]).admin)
    decide.mockResolvedValue({ ok: true, submission: { ...submission, status: 'rejected', points_awarded: 0 }, replayed: false })
    decisionEmail.mockRejectedValue(new Error('SES down'))
    expect((await patch({ ...approve, decision: 'reject', points: 0 })).status).toBe(200)
    expect(reconcile).not.toHaveBeenCalled()

    decisionEmail.mockClear()
    decide.mockResolvedValue({ ok: true, submission, replayed: true })
    reconcile.mockResolvedValue([])
    expect((await patch(approve)).status).toBe(200)
    expect(decisionEmail).not.toHaveBeenCalled()
  })

  it('sends nothing when the decision is refused', async () => {
    supabaseAdminMock.mockReturnValue(createFakeAdmin([]).admin)
    decide.mockResolvedValue({ ok: false, reason: 'ALREADY_DECIDED' })
    expect((await patch(approve)).status).toBe(409)
    expect(decisionEmail).not.toHaveBeenCalled()
  })

  it('revises a decided submission only when asked, and reconciles rewards only when points go up', async () => {
    supabaseAdminMock.mockReturnValue(createFakeAdmin([]).admin)
    revise.mockResolvedValue({ ok: true, submission: { ...submission, status: 'rejected', points_awarded: 0 }, replayed: false, delta: -2 })
    expect((await patch({ ...approve, decision: 'reject', points: 0, revise: true })).status).toBe(200)
    expect(decide).not.toHaveBeenCalled()
    expect(reconcile).not.toHaveBeenCalled()
    expect(decisionEmail).toHaveBeenCalledWith(expect.objectContaining({ revised: true }))

    revise.mockResolvedValue({ ok: false, reason: 'CONFLICT' })
    expect((await patch({ ...approve, revise: true })).status).toBe(409)
  })
})
