import { describe, expect, it } from 'vitest'
import {
  buildCreatorLadder,
  buildCreatorRecurring,
  formatCreatorPoints,
  getClaimableCreatorRewards,
  getCreatorProgress,
  getFirstPointMessage,
  validateSubmissionDraft,
} from './presentation'
import { getCreatorNextReward } from './program'
import type { CreatorLevel, CreatorProgramRules, CreatorReward } from './types'

const level = (reward_level: number, points_required: number, reward_name: string, kind: CreatorLevel['kind'] = 'merch'): CreatorLevel => ({
  reward_level,
  points_required,
  reward_name,
  description: reward_name,
  kind,
  discount_percent: null,
  code_valid_hours: null,
})

const rules: CreatorProgramRules = {
  levels: [level(1, 2, 'Patch'), level(2, 4, 'Code -30 %', 'discount_code'), level(3, 6, 'T-shirt'), level(4, 9, 'Code -50 %', 'discount_code'), level(5, 12, 'Dossard Open', 'bib')],
  recurring: { base_points: 12, interval_points: 4, reward_name: 'Dossard Open ou récompense choisie par l’équipe' },
}

const reward = (reward_level: number, status: CreatorReward['status'], expires_at: string | null = null): CreatorReward => ({
  id: `r${reward_level}`,
  ambassador_id: 'a',
  program_year: 2027,
  reward_level,
  reward_name: `Reward ${reward_level}`,
  kind: 'merch',
  points_required: reward_level * 2,
  status,
  earned_at: '2027-01-01T00:00:00Z',
  expires_at,
  claimed_at: null,
  fulfilled_at: null,
  promo_code_id: null,
})

describe('buildCreatorLadder', () => {
  it('marks reached, next and locked steps', () => {
    const steps = buildCreatorLadder(rules, 5, [reward(1, 'fulfilled')])
    expect(steps.map((step) => step.state)).toEqual(['reached', 'reached', 'next', 'locked', 'locked'])
    expect(steps[0].rewardStatus).toBe('fulfilled')
  })

  it('flags an earned reward past its expiry as expired', () => {
    const steps = buildCreatorLadder(rules, 2, [reward(1, 'earned', '2027-01-01T00:00:00Z')], new Date('2027-06-01T00:00:00Z'))
    expect(steps[0].rewardExpired).toBe(true)
  })
})

describe('buildCreatorRecurring', () => {
  it('counts nothing under the first recurring threshold', () => {
    expect(buildCreatorRecurring(rules, 14)).toMatchObject({ earned: 0, nextAt: 16 })
  })

  it('counts earned recurring rewards above the ladder', () => {
    expect(buildCreatorRecurring(rules, 20)).toMatchObject({ earned: 2, nextAt: 24 })
  })

  it('returns null without a recurring rule', () => {
    expect(buildCreatorRecurring({ levels: rules.levels, recurring: null }, 20)).toBeNull()
  })
})

describe('getClaimableCreatorRewards', () => {
  it('keeps earned and unexpired rewards only, ordered by level', () => {
    const now = new Date('2027-06-01T00:00:00Z')
    const list = getClaimableCreatorRewards(
      [reward(3, 'earned'), reward(1, 'claimed'), reward(2, 'earned', '2027-01-01T00:00:00Z'), reward(4, 'earned', '2027-12-31T00:00:00Z')],
      now,
    )
    expect(list.map((item) => item.reward_level)).toEqual([3, 4])
  })
})

describe('getCreatorProgress', () => {
  it('computes the share between the last threshold and the next one', () => {
    const next = getCreatorNextReward(rules, 5)
    expect(getCreatorProgress(rules, 5, next)).toEqual({ percent: 50, fromPoints: 4, toPoints: 6 })
  })

  it('returns null when nothing is left to reach', () => {
    expect(getCreatorProgress({ levels: rules.levels, recurring: null }, 20, null)).toBeNull()
  })
})

describe('getFirstPointMessage', () => {
  it('thanks a creator at exactly one point', () => {
    const next = getCreatorNextReward(rules, 1)
    expect(getFirstPointMessage(1, next)).toBe('Merci pour ton premier contenu. L’équipe l’a vu. Continue, ton prochain palier est à 2 points.')
  })

  it('says nothing at zero or more than one point', () => {
    expect(getFirstPointMessage(0, getCreatorNextReward(rules, 0))).toBeNull()
    expect(getFirstPointMessage(3, getCreatorNextReward(rules, 3))).toBeNull()
  })
})

describe('formatCreatorPoints', () => {
  it('signs and pluralizes', () => {
    expect(formatCreatorPoints(1)).toBe('+1 point')
    expect(formatCreatorPoints(3)).toBe('+3 points')
    expect(formatCreatorPoints(-2)).toBe('-2 points')
  })
})

describe('validateSubmissionDraft', () => {
  it('accepts a public content link', () => {
    const result = validateSubmissionDraft({ kind: 'content', url: 'https://www.instagram.com/reel/abc/', contactName: '', note: '' })
    expect(result.ok).toBe(true)
  })

  it('rejects a content submission without a link', () => {
    const result = validateSubmissionDraft({ kind: 'content', url: '  ', contactName: '', note: '' })
    expect(result).toEqual({ ok: false, errors: { url: 'Lien public valide requis' } })
  })

  it('requires a contact name for a relay', () => {
    const result = validateSubmissionDraft({ kind: 'relay', url: '', contactName: '', note: '' })
    expect(result).toEqual({ ok: false, errors: { contact_name: 'Nom du contact requis' } })
  })

  it('accepts a relay with a contact name and ignores a leftover link', () => {
    const result = validateSubmissionDraft({ kind: 'relay', url: 'not a url', contactName: 'Club de trail de Vannes', note: 'Affiche posée' })
    expect(result.ok).toBe(true)
  })
})
