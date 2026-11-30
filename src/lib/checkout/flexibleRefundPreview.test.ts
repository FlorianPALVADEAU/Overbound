import { describe, expect, it } from 'vitest'
import { flexibleRefundPreviewCents } from './flexibleRefundPreview'
import type { OrderLine } from './orderLines'

const line = (kind: OrderLine['kind'], amountCents: number): OrderLine => ({ key: `${kind}-${amountCents}`, kind, label: kind, details: [], amountCents })

describe('flexibleRefundPreviewCents', () => {
  it('sums the ticket lines only, not options or the flexible fee', () => {
    expect(flexibleRefundPreviewCents([line('ticket', 5500), line('ticket', 4500), line('upsell', 2500), line('flexible', 500)])).toBe(10000)
  })

  it('gives no figure when a discount applies', () => {
    expect(flexibleRefundPreviewCents([line('ticket', 5500), line('discount', -1000)])).toBeNull()
  })

  it('gives no figure for an empty cart', () => {
    expect(flexibleRefundPreviewCents([])).toBeNull()
  })
})
