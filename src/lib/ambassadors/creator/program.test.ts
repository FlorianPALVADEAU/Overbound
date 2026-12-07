import { describe, expect, it } from 'vitest'
import {
  buildCreatorRules,
  countRecurringRewards,
  getCreatorCurrentLevel,
  getCreatorNextReward,
  listCreatorEarnedTargets,
} from './program'
import type { CreatorLevelRow, CreatorRuleRow } from './types'

const level = (reward_level: number, points_required: number, kind: CreatorLevelRow['kind'] = 'merch'): CreatorLevelRow => ({
  effective_year: 2027, reward_level, points_required, reward_name: `L${reward_level}`, description: '', kind,
  discount_percent: kind === 'discount_code' ? 30 : null, code_valid_hours: null,
})
const levels = [level(1, 2), level(2, 4, 'discount_code'), level(3, 6), level(4, 9, 'discount_code'), level(5, 12, 'bib')]
const rules: CreatorRuleRow[] = [{ effective_year: 2027, recurring_base_points: 12, recurring_interval_points: 4, recurring_reward_name: 'Dossard' }]
const program = buildCreatorRules(levels, rules, 2027)

describe('buildCreatorRules', () => {
  it('uses the latest effective year not after the program year', () => {
    const old = { ...level(1, 1), effective_year: 2026 }
    expect(buildCreatorRules([old, ...levels], rules, 2027).levels).toHaveLength(5)
    expect(buildCreatorRules(levels, rules, 2026).levels).toHaveLength(0)
  })
  it('sorts by points and maps the recurring rule', () => {
    expect(program.levels.map((l) => l.points_required)).toEqual([2, 4, 6, 9, 12])
    expect(program.recurring).toEqual({ base_points: 12, interval_points: 4, reward_name: 'Dossard' })
  })
})

describe('getCreatorNextReward', () => {
  it('points to the next ladder level', () => {
    expect(getCreatorNextReward(program, 0)).toMatchObject({ reward_level: 1, points_remaining: 2, recurring: false })
    expect(getCreatorNextReward(program, 6)).toMatchObject({ reward_level: 4, points_remaining: 3 })
  })
  it('switches to the recurring reward after the last level', () => {
    expect(getCreatorNextReward(program, 12)).toMatchObject({ reward_level: 6, points_required: 16, points_remaining: 4, recurring: true })
    expect(getCreatorNextReward(program, 16)).toMatchObject({ reward_level: 7, points_required: 20, recurring: true })
  })
  it('returns null at the top when there is no recurring rule', () => {
    expect(getCreatorNextReward({ ...program, recurring: null }, 50)).toBeNull()
  })
})

describe('recurring rewards', () => {
  it('counts one per interval above the base', () => {
    expect(countRecurringRewards(program.recurring, 15)).toBe(0)
    expect(countRecurringRewards(program.recurring, 16)).toBe(1)
    expect(countRecurringRewards(program.recurring, 24)).toBe(3)
    expect(countRecurringRewards(null, 99)).toBe(0)
  })
  it('lists every earned reward in order', () => {
    const targets = listCreatorEarnedTargets(program, 20)
    expect(targets.map((t) => t.reward_level)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(targets.at(-1)).toMatchObject({ recurring: true, points_required: 20, kind: 'bib' })
    expect(listCreatorEarnedTargets(program, 1)).toEqual([])
  })
})

describe('getCreatorCurrentLevel', () => {
  it('returns the highest level unlocked', () => {
    expect(getCreatorCurrentLevel(program.levels, 1)).toBe(0)
    expect(getCreatorCurrentLevel(program.levels, 9)).toBe(4)
  })
})
