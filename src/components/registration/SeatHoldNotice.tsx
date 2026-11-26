'use client'

import { useEffect, useState } from 'react'
import { Clock } from 'lucide-react'
import { formatCountdown } from '@/lib/checkout/seatHold'
import type { SeatHoldState } from '@/hooks/registration/useSeatHold'

interface SeatHoldNoticeProps {
  hold: SeatHoldState
  onExpire: () => void
}

/** The real reservation, with the real deadline. Silent when the server did not reserve anything. */
export default function SeatHoldNotice({ hold, onExpire }: SeatHoldNoticeProps) {
  const [now, setNow] = useState(() => Date.now())
  const expiresAt = hold.status === 'held' ? hold.expiresAt : null

  useEffect(() => {
    if (expiresAt === null) return
    const tick = window.setInterval(() => {
      const current = Date.now()
      setNow(current)
      if (current >= expiresAt) onExpire()
    }, 1000)
    return () => window.clearInterval(tick)
  }, [expiresAt, onExpire])

  if (hold.status === 'none') return null
  if (hold.status === 'expired') {
    return (
      <p role="status" className="flex items-start gap-2 rounded-xl bg-muted p-3 text-sm text-muted-foreground">
        <Clock aria-hidden className="mt-0.5 size-4 shrink-0" />
        Ta réservation a expiré. On revérifie qu'il reste de la place quand tu paies.
      </p>
    )
  }
  return (
    <p role="status" className="flex items-start gap-2 rounded-xl bg-primary/10 p-3 text-sm font-medium text-foreground">
      <Clock aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
      <span>
        On te réserve {hold.seats > 1 ? 'tes places' : 'ta place'} pendant{' '}
        <span className="tabular-nums">{formatCountdown(expiresAt === null ? 0 : expiresAt - now)}</span>.
      </span>
    </p>
  )
}
