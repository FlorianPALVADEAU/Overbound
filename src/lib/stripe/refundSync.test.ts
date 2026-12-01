import { describe, expect, it, vi } from 'vitest'
import { syncFullRefund } from './refundSync'

interface Fixture {
  order?: { id: string; status: string } | null
  registrations?: Array<{ id: string; checked_in: boolean }>
  rpcResult?: (id: string) => { data: unknown; error: unknown }
}

const build = ({ order = { id: 'o1', status: 'paid' }, registrations = [], rpcResult }: Fixture = {}) => {
  const updates: Array<Record<string, unknown>> = []
  const rpc = vi.fn(async (_name: string, args: { p_registration_id: string }) =>
    rpcResult ? rpcResult(args.p_registration_id) : { data: { ok: true }, error: null },
  )
  const from = vi.fn((table: string) => {
    if (table === 'orders') {
      return {
        select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: order, error: null }) }) }) }),
        update: (values: Record<string, unknown>) => {
          updates.push(values)
          return { eq: async () => ({ error: null }) }
        },
      }
    }
    return { select: () => ({ eq: () => ({ is: async () => ({ data: registrations, error: null }) }) }) }
  })
  return { admin: { from, rpc } as never, rpc, updates }
}

const charge = { amount: 5000, amount_refunded: 5000, payment_intent: 'pi_1' }

describe('syncFullRefund', () => {
  it('marks the order refunded and cancels its live bibs on a full refund', async () => {
    const { admin, rpc, updates } = build({ registrations: [{ id: 'r1', checked_in: false }, { id: 'r2', checked_in: false }] })
    const outcome = await syncFullRefund(admin, charge)
    expect(outcome).toEqual({ kind: 'synced', orderId: 'o1', cancelled: 2, skipped: 0 })
    expect(updates).toEqual([{ status: 'refunded' }])
    expect(rpc).toHaveBeenCalledTimes(2)
  })

  it('changes nothing on a partial refund', async () => {
    const { admin, rpc, updates } = build()
    expect(await syncFullRefund(admin, { ...charge, amount_refunded: 1000 })).toEqual({ kind: 'ignored', reason: 'partial' })
    expect(rpc).not.toHaveBeenCalled()
    expect(updates).toEqual([])
  })

  it('ignores a charge whose order is unknown', async () => {
    const { admin, rpc } = build({ order: null })
    expect(await syncFullRefund(admin, charge)).toEqual({ kind: 'ignored', reason: 'unknown_order' })
    expect(rpc).not.toHaveBeenCalled()
  })

  it('skips a checked-in bib and reports it', async () => {
    const { admin, rpc } = build({ registrations: [{ id: 'r1', checked_in: true }, { id: 'r2', checked_in: false }] })
    expect(await syncFullRefund(admin, charge)).toMatchObject({ cancelled: 1, skipped: 1 })
    expect(rpc).toHaveBeenCalledTimes(1)
  })

  it('does not rewrite an order already refunded and does not count bibs already cancelled', async () => {
    const { admin, updates } = build({
      order: { id: 'o1', status: 'refunded' },
      registrations: [{ id: 'r1', checked_in: false }],
      rpcResult: () => ({ data: { already_cancelled: true }, error: null }),
    })
    expect(await syncFullRefund(admin, charge)).toMatchObject({ cancelled: 0 })
    expect(updates).toEqual([])
  })

  it('throws when a cancellation fails so Stripe retries', async () => {
    const { admin } = build({ registrations: [{ id: 'r1', checked_in: false }], rpcResult: () => ({ data: null, error: new Error('db') }) })
    await expect(syncFullRefund(admin, charge)).rejects.toThrow('db')
  })
})
