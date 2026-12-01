import { remainingFor } from '../../balance'
import { discountOn } from '../discountAmount'
import { isRankedTicketCode } from '../rules'
import type { DiscountStrategy } from '../strategy'

const TICKETS = { kind: 'tickets' } as const

/** "…RANKEDTICKET" codes: discount the first RANKED ticket of the order, and only that one. */
export const rankedTicketStrategy: DiscountStrategy = {
  name: 'rankedTicket',
  priority: 10,
  matches: (promo) => !promo.targetUpsellId && isRankedTicketCode(promo.code),
  apply: (promo, balance, { participants }) => {
    const firstRanked = participants.find((participant) => !participant.isOpenFormat)
    if (!firstRanked) return { kind: 'rejected', reason: 'RANKED_TICKET_CODE_WITHOUT_RANKED_TICKET' }
    const amountCents = Math.min(discountOn(promo, firstRanked.unitPriceCents), remainingFor(balance, TICKETS))
    return { kind: 'applied', target: TICKETS, amountCents }
  },
}
