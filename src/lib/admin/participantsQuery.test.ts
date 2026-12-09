import { describe, expect, it } from 'vitest'
import { applyParticipantFilters, holderNamePatterns, participantFiltersSchema } from './participantsQuery'

/** Records the PostgREST calls the filters make, in order. */
const recorder = () => {
  const calls: Array<[string, ...unknown[]]> = []
  const chain = {
    eq: (...args: unknown[]) => (calls.push(['eq', ...args]), chain),
    is: (...args: unknown[]) => (calls.push(['is', ...args]), chain),
    not: (...args: unknown[]) => (calls.push(['not', ...args]), chain),
    or: (...args: unknown[]) => (calls.push(['or', ...args]), chain),
    in: (...args: unknown[]) => (calls.push(['in', ...args]), chain),
  }
  return { chain, calls }
}

describe('participant sex filter', () => {
  it('filters on the sex of the bib when a sex is chosen', () => {
    const { chain, calls } = recorder()
    applyParticipantFilters(chain, participantFiltersSchema.parse({ sex: 'femme' }))
    expect(calls).toEqual([['eq', 'sex', 'femme']])
  })

  it('lists the bibs whose sex was never recorded with `none`', () => {
    const { chain, calls } = recorder()
    applyParticipantFilters(chain, participantFiltersSchema.parse({ sex: 'none' }))
    expect(calls).toEqual([['is', 'sex', null]])
  })

  it('adds no sex clause when the filter is not set', () => {
    const { chain, calls } = recorder()
    applyParticipantFilters(chain, participantFiltersSchema.parse({}))
    expect(calls.some(([, column]) => column === 'sex')).toBe(false)
  })

  it('refuses any value outside homme, femme and none', () => {
    expect(participantFiltersSchema.safeParse({ sex: 'autre' }).success).toBe(false)
    expect(participantFiltersSchema.safeParse({ sex: 'homme' }).success).toBe(true)
  })
})

describe('participant flexible and ambassador filters', () => {
  const apply = (filters: object, ids: string[] = []) => {
    const { chain, calls } = recorder()
    applyParticipantFilters(chain, participantFiltersSchema.parse(filters), [], ids)
    return calls
  }

  it('filters on the flexible option both ways', () => {
    expect(apply({ flexible: 'yes' })).toEqual([['eq', 'flexible_refund', true]])
    expect(apply({ flexible: 'no' })).toEqual([['eq', 'flexible_refund', false]])
  })

  it('keeps bibs whose promo code belongs to an ambassador', () => {
    expect(apply({ ambassador: 'yes' }, ['c1', 'c2'])).toEqual([['in', 'promotional_code_id', ['c1', 'c2']]])
  })

  it('matches nothing for « yes » when no ambassador code exists', () => {
    expect(apply({ ambassador: 'yes' })).toEqual([['in', 'promotional_code_id', ['00000000-0000-0000-0000-000000000000']]])
  })

  it('keeps bibs without a code or with a non-ambassador code for « no »', () => {
    expect(apply({ ambassador: 'no' }, ['c1', 'c2'])).toEqual([['or', 'promotional_code_id.is.null,promotional_code_id.not.in.(c1,c2)']])
    expect(apply({ ambassador: 'no' })).toEqual([])
  })

  it('rejects unknown values', () => {
    expect(participantFiltersSchema.safeParse({ flexible: 'maybe' }).success).toBe(false)
  })
})

describe('search by participant name', () => {
  it('matches a single word on first or last name', () => {
    expect(holderNamePatterns('dupont')).toEqual(['%"firstName":"dupont%', '%"lastName":"dupont%'])
  })

  it('tries every first/last split, in both orders', () => {
    expect(holderNamePatterns('Jean Dupont')).toEqual([
      '%"firstName":"Jean%"lastName":"Dupont%',
      '%"firstName":"Dupont%"lastName":"Jean%',
    ])
  })

  it('drops characters that would change the pattern', () => {
    expect(holderNamePatterns('al"%')).toEqual(['%"firstName":"al%', '%"lastName":"al%'])
  })

  it('adds the bibs found by name to the search clause', () => {
    const { chain, calls } = recorder()
    applyParticipantFilters(chain, participantFiltersSchema.parse({ query: 'dupont' }), [], [], ['r1', 'r2'])
    expect(calls).toEqual([['or', 'email.ilike.%dupont%,id.in.(r1,r2)']])
  })
})
