import { createHash } from 'node:crypto'
import type { PricingSupabase } from '@/lib/orderPricing/server'

/** Seats held by other browsers: what the visitor with `exceptHolderKey` cannot buy. Expired holds do not count. */
export const sumActiveHolds = async (admin: PricingSupabase, eventId: string, exceptHolderKey?: string | null): Promise<number> => {
  let query = admin.from('checkout_seat_holds').select('seats').eq('event_id', eventId).gt('expires_at', new Date().toISOString())
  if (exceptHolderKey) query = query.neq('holder_key', exceptHolderKey)
  const { data, error } = await query
  if (error) throw error
  return (data ?? []).reduce((total, row: { seats: number }) => total + row.seats, 0)
}

/** The visitor's IP, hashed: the hold table must not keep addresses. */
export const hashClientIp = (headers: Headers): string => {
  const forwarded = headers.get('x-forwarded-for')
  const ip = (forwarded ? forwarded.split(',')[0].trim() : headers.get('x-real-ip')) || 'unknown'
  return createHash('sha256').update(`seat-hold:${ip}`).digest('hex')
}
