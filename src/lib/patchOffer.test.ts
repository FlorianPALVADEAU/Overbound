import { describe, expect, it } from 'vitest'
import { earnsPatch, isPatchOfferActive } from './patchOffer'

describe('isPatchOfferActive', () => {
  it('runs from 23 December to 25 December 23:59:59, Paris time', () => {
    expect(isPatchOfferActive(new Date('2026-12-22T23:00:00Z'))).toBe(true)
    expect(isPatchOfferActive(new Date('2026-12-25T22:59:59Z'))).toBe(true)
  })

  it('is off before and after', () => {
    expect(isPatchOfferActive(new Date('2026-12-22T22:59:59Z'))).toBe(false)
    expect(isPatchOfferActive(new Date('2026-12-25T23:00:00Z'))).toBe(false)
  })
})

describe('earnsPatch', () => {
  const created_at = '2026-12-24T10:00:00+00:00'

  it('gives one to a ticket ordered during the offer', () => {
    expect(earnsPatch({ created_at, companion_of: null })).toBe(true)
  })

  it('gives none to a companion bib, an older ticket or an unknown date', () => {
    expect(earnsPatch({ created_at, companion_of: 'parent-id' })).toBe(false)
    expect(earnsPatch({ created_at: '2026-12-01T10:00:00+00:00' })).toBe(false)
    expect(earnsPatch({})).toBe(false)
  })
})
