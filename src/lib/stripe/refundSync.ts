import type { SupabaseClient } from '@supabase/supabase-js'

type Admin = Pick<SupabaseClient, 'from' | 'rpc'>

/** The part of a Stripe Charge this module reads. */
export interface RefundedCharge {
  id?: string
  amount?: number
  amount_refunded?: number
  payment_intent?: string | { id: string } | null
}

export type RefundSyncOutcome =
  | { kind: 'ignored'; reason: 'partial' | 'no_payment_intent' | 'unknown_order' }
  | { kind: 'synced'; orderId: string; cancelled: number; skipped: number }

const REASON = 'Remboursement total depuis Stripe'

const paymentIntentId = (charge: RefundedCharge): string | null =>
  typeof charge.payment_intent === 'string' ? charge.payment_intent : (charge.payment_intent?.id ?? null)

/**
 * A fully refunded charge (refund made in the Stripe dashboard or by the admin cancel flow) marks its order
 * refunded and soft-cancels every live bib of that order. A partial refund changes nothing: the participant
 * keeps the ticket. Idempotent: Stripe retries and the admin flow, which cancels first, find nothing left to do.
 * A checked-in bib is left alone and counted in `skipped` for a human decision.
 */
export async function syncFullRefund(admin: Admin, charge: RefundedCharge): Promise<RefundSyncOutcome> {
  const amount = charge.amount ?? 0
  if (amount <= 0 || (charge.amount_refunded ?? 0) < amount) return { kind: 'ignored', reason: 'partial' }

  const intentId = paymentIntentId(charge)
  if (!intentId) return { kind: 'ignored', reason: 'no_payment_intent' }

  const { data: order, error: orderError } = await admin
    .from('orders')
    .select('id, status')
    .eq('provider', 'stripe')
    .eq('provider_order_id', intentId)
    .maybeSingle()
  if (orderError) throw orderError
  if (!order) return { kind: 'ignored', reason: 'unknown_order' }

  if (order.status !== 'refunded') {
    const { error } = await admin.from('orders').update({ status: 'refunded' }).eq('id', order.id)
    if (error) throw error
  }

  const { data: registrations, error: registrationsError } = await admin
    .from('registrations')
    .select('id, checked_in')
    .eq('order_id', order.id)
    .is('cancelled_at', null)
  if (registrationsError) throw registrationsError

  let cancelled = 0
  let skipped = 0
  for (const registration of registrations ?? []) {
    if (registration.checked_in) {
      skipped += 1
      continue
    }
    const { data, error } = await admin.rpc('admin_cancel_registration', {
      p_registration_id: registration.id,
      p_reason: REASON,
    })
    if (error) throw error
    if (!(data as { already_cancelled?: boolean } | null)?.already_cancelled) cancelled += 1
  }

  return { kind: 'synced', orderId: order.id as string, cancelled, skipped }
}
