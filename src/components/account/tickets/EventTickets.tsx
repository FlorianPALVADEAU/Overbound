'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { DownloadIcon, MapPinIcon } from 'lucide-react'
import { Eyebrow } from '@/components/account/AccountScreen'
import { useFlexibleRefund } from '@/hooks/account/useFlexibleRefund'
import { useTicketTransfer } from '@/hooks/account/useTicketTransfer'
import { buildMapsUrl, formatLongDate } from '@/lib/account/format'
import {
  canShowTicketQr,
  countdownDisplay,
  getDaysUntilEvent,
  getEventPhase,
  type EventTicketGroup,
} from '@/lib/account/tickets'
import { FlexibleCancelDialog } from './FlexibleCancelDialog'
import { TicketQrSheet } from './TicketQrSheet'
import { TransferConsentDialog } from './TransferConsentDialog'
import { TicketWallet } from './TicketWallet'
import type { TicketContext } from './ticketPresentation'

const PHASE_EYEBROW = { today: "C'est aujourd'hui", upcoming: 'Prochain départ', past: 'Édition passée' } as const

/** `?ticket=` (emails, legacy links, post-purchase CTA) opens that bib's QR straight away. */
const readRequestedTicketId = () =>
  typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('ticket')

interface EventTicketsProps {
  group: EventTicketGroup
  context: TicketContext
  /** `h2` for the editions listed under the featured one. */
  heading?: 'h1' | 'h2'
}

/** Event heading + the wallet of bibs + the QR sheet: the whole "my race" block. */
export function EventTickets({ group, context, heading: Heading = 'h1' }: EventTicketsProps) {
  const { now } = context
  const { transfer, stateFor, error: transferError, consentTicket, confirmConsent, cancelConsent } = useTicketTransfer()
  const [openId, setOpenId] = useState<string | null>(() => {
    const requested = readRequestedTicketId()
    return group.tickets.some((ticket) => ticket.registration_id === requested) ? requested : null
  })
  const refund = useFlexibleRefund()

  const phase = getEventPhase(group.date, now)
  const days = getDaysUntilEvent(group.date, now)
  const countdown = countdownDisplay(days)
  const qrTickets = useMemo(() => group.tickets.filter((ticket) => canShowTicketQr(ticket, now)), [group.tickets, now])
  const dateLabel = formatLongDate(group.date)
  const invoices = Array.from(new Set(group.tickets.map((ticket) => ticket.invoice_url).filter((url): url is string => Boolean(url))))

  return (
    <div className="space-y-6">
      <header>
        <Eyebrow className="text-primary">{PHASE_EYEBROW[phase]}</Eyebrow>
        <Heading className="mt-2 text-balance text-display-md font-display font-bold uppercase leading-[0.95] tracking-tight md:text-5xl">{group.title}</Heading>

        <dl className="mt-5 flex divide-x divide-border border-y border-border py-4">
          {countdown ? (
            <div className="pr-5">
              <dt className="text-label font-bold uppercase text-muted-foreground">{countdown.caption}</dt>
              <dd className="mt-1 text-3xl font-bold leading-none tracking-tighter tabular-nums text-primary">{countdown.value}</dd>
            </div>
          ) : null}
          {dateLabel ? (
            <div className="min-w-0 px-5 first:pl-0">
              <dt className="text-label font-bold uppercase text-muted-foreground">Date</dt>
              <dd className="mt-1 text-base font-bold leading-tight first-letter:uppercase">{dateLabel}</dd>
            </div>
          ) : null}
        </dl>

        {group.location ? (
          <Link
            href={buildMapsUrl(group.location)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            <MapPinIcon className="size-4 shrink-0" />
            {group.location}
          </Link>
        ) : null}
      </header>

      <TicketWallet
        tickets={group.tickets}
        context={context}
        transferStateFor={stateFor}
        onOpenQr={(ticket) => setOpenId(ticket.registration_id)}
        onTransfer={transfer}
        onCancel={refund.requestCancel}
      />

      {invoices.length > 0 ? (
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          {invoices.map((url, index) => (
            <Link
              key={url}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary"
            >
              <DownloadIcon className="size-4" />
              Facture{invoices.length > 1 ? ` ${index + 1}` : ''}
            </Link>
          ))}
        </div>
      ) : null}

      {transferError ? (
        <p role="alert" className="text-sm text-destructive">
          {transferError}
        </p>
      ) : null}

      <TicketQrSheet tickets={qrTickets} openId={openId} context={context} onOpenChange={setOpenId} />
      <TransferConsentDialog ticket={consentTicket} onConfirm={confirmConsent} onCancel={cancelConsent} />
      <FlexibleCancelDialog
        ticket={refund.ticket}
        pending={refund.pending}
        error={refund.error}
        onConfirm={refund.confirm}
        onClose={refund.close}
      />
    </div>
  )
}
