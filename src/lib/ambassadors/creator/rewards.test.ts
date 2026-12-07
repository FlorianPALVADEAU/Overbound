import { describe, expect, it } from 'vitest'
import { loadCreatorTotal, reconcileCreatorRewards } from './rewards'
import { buildCreatorRules } from './program'
import { createFakeAdmin } from './testAdmin'

const rules = buildCreatorRules(
  [
    { effective_year: 2027, reward_level: 1, points_required: 2, reward_name: 'Patch', description: '', kind: 'merch', discount_percent: null, code_valid_hours: null },
    { effective_year: 2027, reward_level: 2, points_required: 4, reward_name: 'Code -30 %', description: '', kind: 'discount_code', discount_percent: 30, code_valid_hours: 24 },
  ],
  [{ effective_year: 2027, recurring_base_points: 4, recurring_interval_points: 4, recurring_reward_name: 'Dossard' }],
  2027,
)

describe('loadCreatorTotal', () => {
  it('sums the ledger, corrections included', async () => {
    const { admin } = createFakeAdmin([{ data: [{ points: 3 }, { points: 2 }, { points: -1 }], error: null }])
    expect(await loadCreatorTotal(admin, 'a1', 2027)).toBe(4)
  })

  it('throws when the read fails', async () => {
    const { admin } = createFakeAdmin([{ data: null, error: new Error('db down') }])
    await expect(loadCreatorTotal(admin, 'a1', 2027)).rejects.toThrow('db down')
  })
})

describe('reconcileCreatorRewards', () => {
  it('creates a row per reached level, expiring at season end, ignoring duplicates', async () => {
    const { admin, calls } = createFakeAdmin([
      { data: [{ points: 4 }], error: null },
      { data: [{ reward_level: 1 }, { reward_level: 2 }], error: null },
    ])
    const created = await reconcileCreatorRewards(admin, {
      ambassadorId: 'a1',
      programYear: 2027,
      rules,
      seasonEndsAt: '2027-12-31T22:59:59Z',
      now: new Date('2027-02-01T10:00:00Z'),
    })

    expect(created).toEqual([1, 2])
    const upsert = calls.find((c) => c.method === 'upsert')
    const rows = upsert?.args[0] as Array<Record<string, unknown>>
    expect(rows.map((r) => r.reward_level)).toEqual([1, 2])
    expect(rows[0]).toMatchObject({ ambassador_id: 'a1', program_year: 2027, status: 'earned', expires_at: '2027-12-31T22:59:59Z' })
    expect(upsert?.args[1]).toEqual({ onConflict: 'ambassador_id,program_year,reward_level', ignoreDuplicates: true })
  })

  it('creates nothing below the first level', async () => {
    const { admin, calls } = createFakeAdmin([{ data: [{ points: 1 }], error: null }])
    expect(await reconcileCreatorRewards(admin, { ambassadorId: 'a1', programYear: 2027, rules, seasonEndsAt: null })).toEqual([])
    expect(calls.some((c) => c.method === 'upsert')).toBe(false)
  })

  it('throws when the insert fails', async () => {
    const { admin } = createFakeAdmin([
      { data: [{ points: 2 }], error: null },
      { data: null, error: new Error('insert failed') },
    ])
    await expect(reconcileCreatorRewards(admin, { ambassadorId: 'a1', programYear: 2027, rules, seasonEndsAt: null })).rejects.toThrow('insert failed')
  })
})
