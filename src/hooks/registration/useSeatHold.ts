import { useCallback, useEffect, useRef, useState } from 'react'
import { getHolderKey } from '@/lib/checkout/holderKey'
import type { SeatHold } from '@/lib/checkout/seatHold'

export type SeatHoldState =
  | { status: 'none' }
  | { status: 'held'; seats: number; expiresAt: number }
  | { status: 'expired' }

const DEBOUNCE_MS = 600

/**
 * Asks the server to hold the seats of the order while the visitor fills the checkout.
 * The deadline comes from the server and is never extended here: when it passes the notice says so,
 * and the next change of ticket count asks again. A refusal or a failure is silent: no reservation, no notice.
 */
export function useSeatHold(eventId: string, seats: number) {
  const [state, setState] = useState<SeatHoldState>({ status: 'none' })
  const hadHoldRef = useRef(false)

  useEffect(() => {
    const holderKey = getHolderKey()
    if (!holderKey) return
    const controller = new AbortController()

    const timer = window.setTimeout(async () => {
      try {
        if (seats <= 0) {
          if (hadHoldRef.current) {
            hadHoldRef.current = false
            await fetch('/api/checkout/hold', {
              method: 'DELETE',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ eventId, holderKey }),
            })
          }
          setState({ status: 'none' })
          return
        }
        const response = await fetch('/api/checkout/hold', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ eventId, holderKey, seats }),
          signal: controller.signal,
        })
        if (!response.ok) return setState({ status: 'none' })
        const hold = (await response.json()) as SeatHold
        if (!hold.held) return setState({ status: 'none' })
        hadHoldRef.current = true
        const expiresAt = Date.parse(hold.expiresAt)
        setState(expiresAt > Date.now() ? { status: 'held', seats: hold.seats, expiresAt } : { status: 'expired' })
      } catch {
        // Aborted by a newer change, or offline: nothing to show.
      }
    }, DEBOUNCE_MS)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [eventId, seats])

  const markExpired = useCallback(() => setState((current) => (current.status === 'held' ? { status: 'expired' } : current)), [])

  /** Gives the seats back once the order is placed. Best effort: the hold expires on its own anyway. */
  const release = useCallback(() => {
    const holderKey = getHolderKey()
    if (!holderKey || !hadHoldRef.current) return
    hadHoldRef.current = false
    void fetch('/api/checkout/hold', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventId, holderKey }),
      keepalive: true,
    }).catch(() => undefined)
  }, [eventId])

  return { state, markExpired, release }
}
