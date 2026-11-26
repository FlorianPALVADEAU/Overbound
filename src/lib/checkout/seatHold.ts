/**
 * Seat reservation of the checkout (supabase/migrations/20261126120000_checkout_seat_holds.sql).
 * The 15 minutes shown to the visitor are the 15 minutes the database holds: change them here, nowhere else.
 */
export const HOLD_TTL_SECONDS = 15 * 60
/** Share of the capacity that may be held at once for an event. Past it, a visitor simply gets no reservation. */
export const HOLD_MAX_CAPACITY_RATIO = 0.1
export const HOLD_MAX_SEATS_PER_IP = 10
export const HOLD_MAX_SEATS = 100

export type HoldRefusal = 'NO_CAPACITY' | 'SOLD_OUT' | 'HOLD_CEILING' | 'IP_CEILING' | 'EVENT_CLOSED'

export type SeatHold = { held: true; seats: number; expiresAt: string } | { held: false; reason: HoldRefusal }

/** "14:32" for the time left; empty at zero. */
export const formatCountdown = (remainingMs: number): string => {
  const totalSeconds = Math.max(Math.ceil(remainingMs / 1000), 0)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}
