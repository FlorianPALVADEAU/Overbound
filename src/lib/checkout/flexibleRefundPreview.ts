import type { OrderLine } from './orderLines'

/**
 * What a flexible ticket gives back, for the whole cart: the ticket prices only (options and fees
 * are never refunded). Null when a discount applies, because the refund follows the net price per
 * bib and a wrong figure would be a promise we do not keep.
 */
export const flexibleRefundPreviewCents = (lines: readonly OrderLine[]): number | null => {
  if (lines.some((line) => line.kind === 'discount')) return null
  const total = lines.filter((line) => line.kind === 'ticket').reduce((sum, line) => sum + line.amountCents, 0)
  return total > 0 ? total : null
}
