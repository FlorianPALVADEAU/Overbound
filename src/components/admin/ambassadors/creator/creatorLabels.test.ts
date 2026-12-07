import { describe, expect, it } from 'vitest'
import { buildBonus, buildDecision } from './creatorLabels'

const KEY = '8f14e45f-ceea-4c1e-9f6b-2f4f5a1b9c11'
const key = () => KEY

describe('buildDecision', () => {
  it('accepts an approval with points and a reason', () => {
    const result = buildDecision({ decision: 'approve', points: 2, reason: 'Vidéo vue, 40 inscrits cités' }, key)
    expect(result).toEqual({
      ok: true,
      value: { decision: 'approve', points: 2, reason: 'Vidéo vue, 40 inscrits cités', idempotency_key: KEY },
    })
  })

  it('forces 0 points on a rejection', () => {
    const result = buildDecision({ decision: 'reject', points: 3, reason: 'Contenu non public' }, key)
    expect(result.ok && result.value.points).toBe(0)
  })

  it('refuses an approval without points', () => {
    expect(buildDecision({ decision: 'approve', points: 0, reason: 'Ok pour moi' }, key).ok).toBe(false)
  })

  it('refuses a missing reason', () => {
    expect(buildDecision({ decision: 'reject', points: 0, reason: ' ' }, key).ok).toBe(false)
  })
})

describe('buildBonus', () => {
  it('accepts a positive bonus', () => {
    expect(buildBonus({ points: 3, reason: 'Contenu viral' }, key).ok).toBe(true)
  })

  it('accepts a removal', () => {
    expect(buildBonus({ points: -2, reason: 'Erreur de saisie' }, key).ok).toBe(true)
  })

  it('refuses zero points', () => {
    expect(buildBonus({ points: 0, reason: 'Rien à faire' }, key).ok).toBe(false)
  })
})
