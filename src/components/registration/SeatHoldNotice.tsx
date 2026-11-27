'use client'

import { useEffect, useState } from 'react'
import { Clock } from 'lucide-react'
import { formatCountdown } from '@/lib/checkout/seatHold'
import type { SeatHoldState } from '@/hooks/registration/useSeatHold'
import { cn } from '@/lib/utils'

interface SeatHoldNoticeProps {
  hold: SeatHoldState
  onExpire: () => void
  /** Mobile bar: one line, the explanation sentence is dropped. */
  compact?: boolean
}

const WARNING_BELOW_MS = 5 * 60_000
const URGENT_BELOW_MS = 60_000

/** The real reservation, with the real deadline: red from the start, solid red and pulsing as the real deadline nears. */
export default function SeatHoldNotice({ hold, onExpire, compact = false }: SeatHoldNoticeProps) {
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
      <p role="status" className="flex items-start gap-2 rounded-xl border border-border bg-muted p-3 text-sm text-muted-foreground">
        <Clock aria-hidden className="mt-0.5 size-4 shrink-0" />
        Ta réservation a expiré. On revérifie qu'il reste de la place quand tu paies.
      </p>
    )
  }

  const remaining = expiresAt === null ? 0 : expiresAt - now
  const urgent = remaining < URGENT_BELOW_MS
  const warning = remaining < WARNING_BELOW_MS
  const plural = hold.seats > 1

  return (
    <div
      role="status"
      className={cn(
        'flex items-center gap-3 rounded-xl border-2 border-destructive transition-colors duration-300',
        compact ? 'p-2' : 'p-4',
        warning ? 'bg-destructive text-background shadow-lg' : 'bg-destructive/15 text-foreground',
        urgent && 'motion-safe:animate-pulse',
      )}
    >
      <Clock aria-hidden className={cn('shrink-0', compact ? 'size-6' : 'size-8', warning ? 'text-background' : 'text-destructive')} />
      <div className="min-w-0 flex-1">
        <p className={cn('font-semibold leading-tight', compact ? 'text-sm' : 'text-base')}>
          {urgent
            ? `Dernière minute : ${plural ? 'tes places sont' : 'ta place est'} bientôt remise en vente`
            : warning
              ? `${plural ? 'Tes places sont réservées' : 'Ta place est réservée'} encore quelques minutes`
              : `On te réserve ${plural ? 'tes places' : 'ta place'}, finalise vite`}
        </p>
        {compact ? null : (
          <p className={cn('text-xs', warning ? 'text-background/80' : 'text-muted-foreground')}>
            Passé ce délai, {plural ? 'elles peuvent' : 'elle peut'} être prises par quelqu'un d'autre.
          </p>
        )}
      </div>
      <span
        className={cn(
          'shrink-0 font-display uppercase tabular-nums',
          compact ? 'text-title' : 'text-display-md',
          warning ? 'text-background' : 'text-destructive',
        )}
      >
        {formatCountdown(remaining)}
      </span>
    </div>
  )
}
