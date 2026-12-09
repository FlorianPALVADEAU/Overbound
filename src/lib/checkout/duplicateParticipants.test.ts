import { describe, expect, it } from 'vitest'
import { duplicateParticipantIndexes } from './duplicateParticipants'

describe('duplicateParticipantIndexes', () => {
  it('flags the repeats, not the first occurrence', () => {
    const list = Array.from({ length: 3 }, () => ({ firstName: 'Jean', lastName: 'Dupont' }))
    expect([...duplicateParticipantIndexes(list)]).toEqual([1, 2])
  })
  it('ignores case, accents and spacing', () => {
    const list = [
      { firstName: 'Élodie', lastName: 'Martin ' },
      { firstName: 'elodie', lastName: 'MARTIN' },
    ]
    expect([...duplicateParticipantIndexes(list)]).toEqual([1])
  })
  it('accepts distinct people and blank names', () => {
    const list = [
      { firstName: 'Jean', lastName: 'Dupont' },
      { firstName: 'Jeanne', lastName: 'Dupont' },
      { firstName: '', lastName: '' },
      { firstName: '', lastName: '' },
    ]
    expect(duplicateParticipantIndexes(list).size).toBe(0)
  })
})
