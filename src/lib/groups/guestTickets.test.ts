import { describe, expect, it } from 'vitest'
import { findGuestTickets, maskEmail, toPublicGuestTicket, type GroupRegistrationRow } from './guestTickets'

const reg = (overrides: Partial<GroupRegistrationRow>): GroupRegistrationRow => ({
  id: 'r1',
  user_id: 'u1',
  email: 'owner@free.fr',
  bib_number: 1,
  companion_of: null,
  cancelled_at: null,
  ...overrides,
})
const owners = new Map([['u1', 'Owner@free.fr']])

describe('findGuestTickets', () => {
  it('lists a ticket whose email differs from the owner account', () => {
    const result = findGuestTickets([reg({}), reg({ id: 'r2', email: 'datnwagm@free.fr', bib_number: 105 })], owners)
    expect(result).toEqual([
      { registration_id: 'r2', email: 'datnwagm@free.fr', owner_profile_id: 'u1', bib_number: 105 },
    ])
  })

  it('ignores the owner own ticket, whatever the email case', () => {
    expect(findGuestTickets([reg({ email: ' OWNER@free.fr ' })], owners)).toEqual([])
  })

  it('ignores cancelled tickets and OPEN companions', () => {
    const rows = [
      reg({ id: 'a', email: 'x@y.fr', cancelled_at: '2026-01-01' }),
      reg({ id: 'b', email: 'x@y.fr', companion_of: 'r1' }),
    ]
    expect(findGuestTickets(rows, owners)).toEqual([])
  })

  it('does not guess when the owner email is unknown', () => {
    expect(findGuestTickets([reg({ email: 'x@y.fr' })], new Map())).toEqual([])
  })
})

describe('maskEmail', () => {
  it('keeps two letters and the domain', () => {
    expect(maskEmail('marinewagner@free.fr')).toBe('ma***@free.fr')
  })
})

describe('toPublicGuestTicket', () => {
  it('replaces the email by its masked form and never leaks the full address', () => {
    const publicTicket = toPublicGuestTicket({ registration_id: 'r2', email: 'datnwagm@free.fr', owner_profile_id: 'u1', bib_number: 105 })
    expect(publicTicket).toEqual({ registration_id: 'r2', masked_email: 'da***@free.fr', owner_profile_id: 'u1', bib_number: 105 })
    expect(JSON.stringify(publicTicket)).not.toContain('datnwagm')
  })
})
