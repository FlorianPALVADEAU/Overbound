import { describe, expect, it } from 'vitest'
import { decideCreatorSubmission, grantCreatorBonus, reviseCreatorSubmission } from './decisions'
import { createFakeAdmin } from './testAdmin'

const KEY = '8c1a8a52-3f7f-4a3e-9f1e-5b6f3c3e2a10'
const submission = { id: 's1', ambassador_id: 'a1', program_year: 2027, status: 'approved' }
const approve = { decision: 'approve' as const, points: 2, reason: 'Vidéo vue 300 fois', idempotency_key: KEY }
const reject = { decision: 'reject' as const, points: 0, reason: 'Compte privé', idempotency_key: KEY }

describe('decideCreatorSubmission', () => {
  it('approves a pending submission and writes the points to the ledger', async () => {
    const { admin, calls } = createFakeAdmin([
      { data: submission, error: null },
      { data: null, error: null },
    ])
    const result = await decideCreatorSubmission(admin, { submissionId: 's1', actorProfileId: 'admin1', input: approve })

    expect(result).toEqual({ ok: true, submission, replayed: false })
    const guard = calls.filter((c) => c.table === 'ambassador_creator_submissions' && c.method === 'eq').map((c) => c.args)
    expect(guard).toContainEqual(['status', 'pending'])
    const ledger = calls.find((c) => c.table === 'ambassador_creator_points' && c.method === 'insert')?.args[0]
    expect(ledger).toMatchObject({ ambassador_id: 'a1', program_year: 2027, points: 2, kind: 'submission', submission_id: 's1', idempotency_key: KEY })
  })

  it('rejects without any ledger row', async () => {
    const { admin, calls } = createFakeAdmin([{ data: { ...submission, status: 'rejected' }, error: null }])
    const result = await decideCreatorSubmission(admin, { submissionId: 's1', actorProfileId: 'admin1', input: reject })
    expect(result.ok).toBe(true)
    expect(calls.some((c) => c.table === 'ambassador_creator_points')).toBe(false)
  })

  it('reports an unknown submission', async () => {
    const { admin } = createFakeAdmin([
      { data: null, error: null },
      { data: null, error: null },
    ])
    expect(await decideCreatorSubmission(admin, { submissionId: 'nope', actorProfileId: 'admin1', input: approve })).toEqual({
      ok: false,
      reason: 'NOT_FOUND',
    })
  })

  it('refuses a submission another admin already decided', async () => {
    const { admin } = createFakeAdmin([
      { data: null, error: null },
      { data: submission, error: null },
      { data: null, error: null },
    ])
    expect(await decideCreatorSubmission(admin, { submissionId: 's1', actorProfileId: 'admin1', input: approve })).toEqual({
      ok: false,
      reason: 'ALREADY_DECIDED',
    })
  })

  it('treats the same click sent twice as a successful replay', async () => {
    const { admin } = createFakeAdmin([
      { data: null, error: null },
      { data: submission, error: null },
      { data: { id: 'ledger1' }, error: null },
    ])
    expect(await decideCreatorSubmission(admin, { submissionId: 's1', actorProfileId: 'admin1', input: approve })).toEqual({
      ok: true,
      submission,
      replayed: true,
    })
  })

  it('puts the submission back to pending when the ledger insert fails', async () => {
    const { admin, calls } = createFakeAdmin([
      { data: submission, error: null },
      { data: null, error: new Error('ledger down') },
      { data: null, error: null },
    ])
    await expect(decideCreatorSubmission(admin, { submissionId: 's1', actorProfileId: 'admin1', input: approve })).rejects.toThrow('ledger down')
    const revert = calls.filter((c) => c.table === 'ambassador_creator_submissions' && c.method === 'update')[1]
    expect(revert.args[0]).toMatchObject({ status: 'pending', points_awarded: 0, decided_by: null })
  })
})

describe('grantCreatorBonus', () => {
  const input = { points: 2, reason: 'Vidéo virale', idempotency_key: KEY }

  it('appends a bonus row with its reason', async () => {
    const { admin, calls } = createFakeAdmin([{ data: null, error: null }])
    expect(await grantCreatorBonus(admin, { ambassadorId: 'a1', programYear: 2027, actorProfileId: 'admin1', input })).toEqual({ replayed: false })
    expect(calls.find((c) => c.method === 'insert')?.args[0]).toMatchObject({ kind: 'bonus', points: 2, reason: 'Vidéo virale', submission_id: null })
  })

  it('is idempotent on the key', async () => {
    const { admin } = createFakeAdmin([{ data: null, error: { code: '23505' } }])
    expect(await grantCreatorBonus(admin, { ambassadorId: 'a1', programYear: 2027, actorProfileId: 'admin1', input })).toEqual({ replayed: true })
  })

  it('throws on any other error', async () => {
    const { admin } = createFakeAdmin([{ data: null, error: new Error('db down') }])
    await expect(grantCreatorBonus(admin, { ambassadorId: 'a1', programYear: 2027, actorProfileId: 'admin1', input })).rejects.toThrow('db down')
  })
})

describe('reviseCreatorSubmission', () => {
  const approved = { id: 's1', ambassador_id: 'a1', program_year: 2027, status: 'approved', points_awarded: 1, decision_reason: 'ok', decided_by: 'admin0', decided_at: '2027-01-01T00:00:00Z' }
  const revise = { decision: 'approve' as const, points: 3, reason: 'Finalement 12 inscrits', idempotency_key: KEY }
  const ledgerInsert = (calls: { table: string; method: string; args: unknown[] }[]) =>
    calls.find((c) => c.table === 'ambassador_creator_points' && c.method === 'insert')?.args[0]

  it('raises the points of an approved submission with a bonus row for the difference', async () => {
    const { admin, calls } = createFakeAdmin([
      { data: null, error: null },
      { data: approved, error: null },
      { data: { ...approved, points_awarded: 3 }, error: null },
      { data: { id: 'p1' }, error: null },
      { data: null, error: null },
    ])
    const result = await reviseCreatorSubmission(admin, { submissionId: 's1', actorProfileId: 'admin1', input: revise })
    expect(result).toMatchObject({ ok: true, replayed: false, delta: 2 })
    expect(ledgerInsert(calls)).toMatchObject({ points: 2, kind: 'bonus', submission_id: 's1', idempotency_key: KEY })
    expect(calls).toContainEqual({ table: 'ambassador_creator_submissions', method: 'eq', args: ['points_awarded', 1] })
  })

  it('pays a refused submission once approved, as its submission row', async () => {
    const rejected = { ...approved, status: 'rejected', points_awarded: 0 }
    const { admin, calls } = createFakeAdmin([
      { data: null, error: null },
      { data: rejected, error: null },
      { data: { ...rejected, status: 'approved', points_awarded: 3 }, error: null },
      { data: null, error: null },
      { data: null, error: null },
    ])
    expect(await reviseCreatorSubmission(admin, { submissionId: 's1', actorProfileId: 'admin1', input: revise })).toMatchObject({ ok: true, delta: 3 })
    expect(ledgerInsert(calls)).toMatchObject({ points: 3, kind: 'submission' })
  })

  it('takes the points back when an approved submission is refused', async () => {
    const { admin, calls } = createFakeAdmin([
      { data: null, error: null },
      { data: approved, error: null },
      { data: { ...approved, status: 'rejected', points_awarded: 0 }, error: null },
      { data: { id: 'p1' }, error: null },
      { data: null, error: null },
    ])
    expect(await reviseCreatorSubmission(admin, { submissionId: 's1', actorProfileId: 'admin1', input: reject })).toMatchObject({ ok: true, delta: -1 })
    expect(ledgerInsert(calls)).toMatchObject({ points: -1, kind: 'bonus' })
  })

  it('refuses a pending submission, a concurrent change, and replays a known key', async () => {
    const pending = createFakeAdmin([{ data: null, error: null }, { data: { ...approved, status: 'pending', points_awarded: 0 }, error: null }])
    expect(await reviseCreatorSubmission(pending.admin, { submissionId: 's1', actorProfileId: 'admin1', input: revise })).toEqual({ ok: false, reason: 'NOT_DECIDED' })

    const raced = createFakeAdmin([{ data: null, error: null }, { data: approved, error: null }, { data: null, error: null }])
    expect(await reviseCreatorSubmission(raced.admin, { submissionId: 's1', actorProfileId: 'admin1', input: revise })).toEqual({ ok: false, reason: 'CONFLICT' })
    expect(raced.calls.some((c) => c.method === 'insert')).toBe(false)

    const replay = createFakeAdmin([{ data: { id: 'p9' }, error: null }, { data: approved, error: null }])
    expect(await reviseCreatorSubmission(replay.admin, { submissionId: 's1', actorProfileId: 'admin1', input: revise })).toMatchObject({ ok: true, replayed: true })
    expect(replay.calls.some((c) => c.method === 'update')).toBe(false)
  })

  it('puts the submission back when the ledger row fails', async () => {
    const { admin, calls } = createFakeAdmin([
      { data: null, error: null },
      { data: approved, error: null },
      { data: { ...approved, points_awarded: 3 }, error: null },
      { data: { id: 'p1' }, error: null },
      { data: null, error: new Error('db down') },
      { data: null, error: null },
    ])
    await expect(reviseCreatorSubmission(admin, { submissionId: 's1', actorProfileId: 'admin1', input: revise })).rejects.toThrow('db down')
    const updates = calls.filter((c) => c.table === 'ambassador_creator_submissions' && c.method === 'update').map((c) => c.args[0])
    expect(updates[1]).toMatchObject({ status: 'approved', points_awarded: 1, decision_reason: 'ok' })
  })
})
