import { describe, expect, it } from 'vitest'
import { buildRegistrationExtras, summarizeOrderExtras, type RegistrationExtras } from './registrationExtras'

const regs = [
  { id: 'r1', flexible_refund: true, promotional_code_id: 'p1' },
  { id: 'r2', flexible_refund: false, promotional_code_id: 'p2' },
  { id: 'r3', flexible_refund: null, promotional_code_id: null },
]
const promos = [
  { id: 'p1', code: 'AMB10', ambassadors: null, ambassador_codes: [{ ambassador_id: 'a1' }] },
  { id: 'p2', code: 'LUOFF30', ambassadors: null, ambassador_codes: [] },
]

describe('buildRegistrationExtras', () => {
  it('flags flexible bibs, ambassador codes (multi-code table too) and lists options', () => {
    const map = buildRegistrationExtras(regs, promos, [{ registration_id: 'r1', name: 'T-shirt', quantity: 2 }])
    expect(map.get('r1')).toEqual({ flexible: true, promo: { code: 'AMB10', isAmbassador: true }, upsells: [{ name: 'T-shirt', quantity: 2 }] })
    expect(map.get('r2')).toEqual({ flexible: false, promo: { code: 'LUOFF30', isAmbassador: false }, upsells: [] })
    expect(map.get('r3')).toEqual({ flexible: false, promo: null, upsells: [] })
  })

  it('ignores a promo id that no longer resolves', () => {
    const map = buildRegistrationExtras([{ id: 'r1', flexible_refund: false, promotional_code_id: 'gone' }], [], [])
    expect(map.get('r1')?.promo).toBeNull()
  })
})

describe('summarizeOrderExtras', () => {
  it('counts flexible bibs, dedupes codes and sums options by name', () => {
    const extras: RegistrationExtras[] = [
      { flexible: true, promo: { code: 'AMB10', isAmbassador: true }, upsells: [{ name: 'T-shirt', quantity: 1 }] },
      { flexible: false, promo: { code: 'AMB10', isAmbassador: true }, upsells: [{ name: 'T-shirt', quantity: 2 }] },
    ]
    expect(summarizeOrderExtras(extras)).toEqual({
      flexibleCount: 1,
      promoCodes: [{ code: 'AMB10', isAmbassador: true }],
      upsells: [{ name: 'T-shirt', quantity: 3 }],
    })
  })
})
