import { describe, expect, it } from 'vitest'
import { fulfilCreatorReward, listCreatorRewardsToHandOver, listCreatorSubmissions } from './admin'
import { createFakeAdmin } from './testAdmin'

describe('listCreatorSubmissions', () => {
  it('lists the queue with who sent each submission, joined or not as an array', async () => {
    const { admin, calls } = createFakeAdmin([
      { data: [{ id: 's1', ambassador_id: 'a1' }, { id: 's2', ambassador_id: 'a2' }], error: null },
      {
        data: [
          { id: 'a1', profile: { first_name: 'Abby', last_name: 'M', email: 'abby@example.com' } },
          { id: 'a2', profile: [{ first_name: null, last_name: null, email: 'bob@example.com' }] },
        ],
        error: null,
      },
    ])
    const rows = await listCreatorSubmissions(admin, { status: 'pending' })

    expect(rows.map((r) => [r.ambassadorName, r.ambassadorEmail])).toEqual([
      ['Abby M', 'abby@example.com'],
      ['bob@example.com', 'bob@example.com'],
    ])
    expect(calls).toContainEqual({ table: 'ambassador_creator_submissions', method: 'eq', args: ['status', 'pending'] })
  })

  it('returns an empty list without a second query', async () => {
    const { admin, calls } = createFakeAdmin([{ data: [], error: null }])
    expect(await listCreatorSubmissions(admin, { status: 'pending' })).toEqual([])
    expect(calls.some((c) => c.table === 'ambassadors')).toBe(false)
  })

  it('throws when the read fails', async () => {
    const { admin } = createFakeAdmin([{ data: null, error: new Error('db down') }])
    await expect(listCreatorSubmissions(admin, { status: 'pending' })).rejects.toThrow('db down')
  })
})

describe('fulfilCreatorReward', () => {
  it('marks a claimed reward as handed over', async () => {
    const reward = { id: 'r1', status: 'fulfilled' }
    const { admin, calls } = createFakeAdmin([{ data: reward, error: null }])
    expect(await fulfilCreatorReward(admin, { rewardId: 'r1', now: new Date('2027-03-01T10:00:00Z') })).toEqual({ ok: true, reward })
    expect(calls).toContainEqual({ table: 'ambassador_creator_rewards', method: 'eq', args: ['status', 'claimed'] })
  })

  it('refuses a reward that is not claimed and reports an unknown one', async () => {
    const notClaimed = createFakeAdmin([{ data: null, error: null }, { data: { id: 'r1' }, error: null }])
    expect(await fulfilCreatorReward(notClaimed.admin, { rewardId: 'r1' })).toEqual({ ok: false, reason: 'NOT_CLAIMED' })
    const unknown = createFakeAdmin([{ data: null, error: null }, { data: null, error: null }])
    expect(await fulfilCreatorReward(unknown.admin, { rewardId: 'nope' })).toEqual({ ok: false, reason: 'NOT_FOUND' })
  })
})

describe('listCreatorRewardsToHandOver', () => {
  it('lists claimed rewards with who claimed them', async () => {
    const { admin, calls } = createFakeAdmin([
      { data: [{ id: 'r1', ambassador_id: 'a1', status: 'claimed' }], error: null },
      { data: [{ id: 'a1', profile: { first_name: 'Abby', last_name: null, email: 'abby@example.com' } }], error: null },
    ])
    const rows = await listCreatorRewardsToHandOver(admin)
    expect(rows).toEqual([{ id: 'r1', ambassador_id: 'a1', status: 'claimed', ambassadorName: 'Abby', ambassadorEmail: 'abby@example.com' }])
    expect(calls).toContainEqual({ table: 'ambassador_creator_rewards', method: 'eq', args: ['status', 'claimed'] })
  })

  it('falls back to the id when the ambassador has no profile, and throws on a read error', async () => {
    const orphan = createFakeAdmin([{ data: [{ id: 'r1', ambassador_id: 'a9' }], error: null }, { data: [], error: null }])
    expect((await listCreatorRewardsToHandOver(orphan.admin))[0]).toMatchObject({ ambassadorName: 'a9', ambassadorEmail: '' })
    const failing = createFakeAdmin([{ data: null, error: new Error('db down') }])
    await expect(listCreatorRewardsToHandOver(failing.admin)).rejects.toThrow('db down')
  })
})
