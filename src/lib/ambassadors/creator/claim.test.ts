import { describe, expect, it } from 'vitest'
import { attachCodeToReward, claimCreatorReward, createCreatorDiscountCode, generateCreatorCode, releaseCreatorRewardClaim, resolveCodeExpiry } from './claim'
import { createFakeAdmin } from './testAdmin'

const now = new Date('2027-03-01T10:00:00Z')
const reward = { id: 'r1', reward_level: 2, kind: 'discount_code', status: 'claimed' }

describe('claimCreatorReward', () => {
  it('claims an earned, unexpired reward of the season only', async () => {
    const { admin, calls } = createFakeAdmin([{ data: reward, error: null }])
    expect(await claimCreatorReward(admin, { ambassadorId: 'a1', programYear: 2027, rewardLevel: 2, now })).toEqual({ ok: true, reward })
    const filters = calls.filter((c) => c.method === 'eq').map((c) => c.args)
    expect(filters).toContainEqual(['status', 'earned'])
    expect(filters).toContainEqual(['program_year', 2027])
    expect(calls).toContainEqual({ table: 'ambassador_creator_rewards', method: 'or', args: [`expires_at.is.null,expires_at.gt.${now.toISOString()}`] })
  })

  it('reports a reward that does not exist, an expired one and a second claim', async () => {
    const cases: Array<[unknown, string]> = [
      [null, 'NOT_FOUND'],
      [{ status: 'earned', expires_at: '2027-01-01T00:00:00Z' }, 'EXPIRED'],
      [{ status: 'claimed' }, 'NOT_CLAIMABLE'],
      [{ status: 'cancelled' }, 'NOT_CLAIMABLE'],
    ]
    for (const [existing, reason] of cases) {
      const { admin } = createFakeAdmin([
        { data: null, error: null },
        { data: existing, error: null },
      ])
      expect(await claimCreatorReward(admin, { ambassadorId: 'a1', programYear: 2027, rewardLevel: 2, now })).toEqual({ ok: false, reason })
    }
  })

  it('throws when the update fails', async () => {
    const { admin } = createFakeAdmin([{ data: null, error: new Error('db down') }])
    await expect(claimCreatorReward(admin, { ambassadorId: 'a1', programYear: 2027, rewardLevel: 2, now })).rejects.toThrow('db down')
  })
})

describe('releaseCreatorRewardClaim', () => {
  it('puts a claimed, unfulfilled reward back to earned and drops its code link', async () => {
    const { admin, calls } = createFakeAdmin([{ data: null, error: null }])
    await releaseCreatorRewardClaim(admin, 'r1')
    expect(calls.find((c) => c.method === 'update')?.args[0]).toEqual({ status: 'earned', claimed_at: null, promo_code_id: null })
  })

  it('throws when the update fails', async () => {
    const { admin } = createFakeAdmin([{ data: null, error: new Error('db down') }])
    await expect(releaseCreatorRewardClaim(admin, 'r1')).rejects.toThrow('db down')
  })
})

describe('code expiry and generation', () => {
  it('lives code_valid_hours, else until season end, else one year', () => {
    expect(resolveCodeExpiry({ code_valid_hours: 24 }, now, '2027-12-31T22:59:59Z').toISOString()).toBe('2027-03-02T10:00:00.000Z')
    expect(resolveCodeExpiry({ code_valid_hours: null }, now, '2027-12-31T22:59:59Z').toISOString()).toBe('2027-12-31T22:59:59.000Z')
    expect(resolveCodeExpiry({ code_valid_hours: null }, now, null).toISOString()).toBe('2028-02-29T10:00:00.000Z')
  })

  it('generates unguessable codes without ambiguous characters', () => {
    const codes = new Set(Array.from({ length: 50 }, generateCreatorCode))
    expect(codes.size).toBe(50)
    for (const code of codes) expect(code).toMatch(/^CREA-[A-HJ-NP-Z2-9]{8}$/)
  })
})

describe('createCreatorDiscountCode', () => {
  const level = { reward_name: 'Code -30 % valable 24 h', discount_percent: 30, code_valid_hours: 24 }

  it('creates a single-use code that is not an ambassador code', async () => {
    const { admin, calls } = createFakeAdmin([{ data: { id: 'p1', code: 'CREA-AAAAAAAA' }, error: null }])
    const code = await createCreatorDiscountCode(admin, { level, now, seasonEndsAt: null })

    expect(code).toEqual({ id: 'p1', code: 'CREA-AAAAAAAA', expiresAt: '2027-03-02T10:00:00.000Z' })
    const inserted = calls.find((c) => c.table === 'promotional_codes' && c.method === 'insert')?.args[0] as Record<string, unknown>
    expect(inserted).toMatchObject({ discount_percent: 30, usage_limit: 1, is_active: true, valid_until: '2027-03-02T10:00:00.000Z' })
    // No ambassador link of any kind is written.
    expect(calls.some((c) => c.table === 'ambassadors' || c.table === 'ambassador_promotional_codes')).toBe(false)
  })

  it('retries with a fresh code when the generated one already exists', async () => {
    const { admin, calls } = createFakeAdmin([
      { data: null, error: { code: '23505' } },
      { data: { id: 'p2', code: 'CREA-BBBBBBBB' }, error: null },
    ])
    expect((await createCreatorDiscountCode(admin, { level, now, seasonEndsAt: null })).id).toBe('p2')
    expect(calls.filter((c) => c.method === 'insert')).toHaveLength(2)
  })

  it('throws on a database error and on a level without discount', async () => {
    const { admin } = createFakeAdmin([{ data: null, error: new Error('db down') }])
    await expect(createCreatorDiscountCode(admin, { level, now, seasonEndsAt: null })).rejects.toThrow('db down')
    await expect(createCreatorDiscountCode(admin, { level: { ...level, discount_percent: null }, now, seasonEndsAt: null })).rejects.toThrow('discount_percent')
  })
})

describe('attachCodeToReward', () => {
  it('stores the code and marks the discount reward as handed over', async () => {
    const { admin, calls } = createFakeAdmin([{ data: { ...reward, status: 'fulfilled', promo_code_id: 'p1' }, error: null }])
    const result = await attachCodeToReward(admin, { rewardId: 'r1', promoCodeId: 'p1', now })
    expect(result.promo_code_id).toBe('p1')
    expect(calls.find((c) => c.method === 'update')?.args[0]).toMatchObject({ promo_code_id: 'p1', status: 'fulfilled', fulfilled_at: now.toISOString() })
  })
})
