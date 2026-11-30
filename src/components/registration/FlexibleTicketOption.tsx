'use client'

import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { FLEXIBLE_SECTION_ID } from '@/lib/checkout/fieldIds'
import { joinName } from '@/lib/registration'
import { TICKET_TRANSFER_FEE_CENTS, formatTransferFee } from '@/lib/tickets/transferPolicy'
import { FLEXIBLE_REFUND_DEADLINE_DAYS, FLEXIBLE_TICKET_FEE_CENTS } from '@/lib/tickets/flexibleTicket'
import { cn } from '@/lib/utils'
import type { Participant } from './types'

interface FlexibleTicketOptionProps {
  participants: Participant[]
  onChange: (participantId: string, flexible: boolean) => void
  /** Set once the visitor tried to pay without answering. */
  error?: string | null
  /** Ticket prices of the cart, refunded in full by the option. Null when not known for sure. */
  refundCents?: number | null
  currency?: string
}

const LONG_LIST = 8

const formatFee = () => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(FLEXIBLE_TICKET_FEE_CENTS / 100)

const formatAmount = (cents: number, currency: string) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: currency.toUpperCase() }).format(cents / 100)

type Mode = 'undecided' | 'with' | 'without' | 'some'

const modeOf = (participants: Participant[]): Mode => {
  if (participants.every((participant) => participant.flexible === undefined)) return 'undecided'
  if (participants.every((participant) => participant.flexible === true)) return 'with'
  if (participants.every((participant) => participant.flexible === false)) return 'without'
  return 'some'
}

interface ChoiceCardProps {
  id?: string
  selected: boolean
  title: string
  price: string
  badge?: string
  points: Array<{ ok: boolean; text: string }>
  onSelect: () => void
}

/** One of the two answers: what it costs and what it means, written out, no hidden pop-up. */
function ChoiceCard({ id, selected, title, price, badge, points, onSelect }: ChoiceCardProps) {
  return (
    <button
      type="button"
      id={id}
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        'flex min-h-11 w-full flex-col gap-3 rounded-2xl border bg-card p-4 text-left transition-colors duration-200',
        selected ? 'border-primary ring-2 ring-primary' : 'border-border hover:border-primary/60',
      )}
    >
      <span className="flex items-start justify-between gap-3">
        <span className="flex flex-wrap items-center gap-2">
          <span
            aria-hidden="true"
            className={cn(
              'flex size-5 shrink-0 items-center justify-center rounded-full border-2',
              selected ? 'border-primary bg-primary text-background' : 'border-border',
            )}
          >
            {selected ? <Check className="size-3" /> : null}
          </span>
          <span className="text-base font-semibold">{title}</span>
          {badge ? (
            <span className="rounded-full bg-primary px-2 py-0.5 text-label font-semibold uppercase text-background">{badge}</span>
          ) : null}
        </span>
        <span className="shrink-0 text-base font-semibold text-primary">{price}</span>
      </span>
      <ul className="space-y-2 text-sm text-muted-foreground">
        {points.map((point) => (
          <li key={point.text} className="flex items-start gap-2">
            {point.ok ? (
              <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
            ) : (
              <X aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
            )}
            <span>{point.text}</span>
          </li>
        ))}
      </ul>
    </button>
  )
}

/**
 * The visitor answers for every bib: with or without. Nothing is pre-ticked,
 * both consequences are written next to the choice, and the pay button stays
 * enabled: paying unanswered brings the visitor back here.
 */
export default function FlexibleTicketOption({ participants, onChange, error, refundCents, currency = 'EUR' }: FlexibleTicketOptionProps) {
  const [showList, setShowList] = useState(false)
  const total = participants.length
  const mode = modeOf(participants)
  const setAll = (flexible: boolean) => participants.forEach((participant) => onChange(participant.id, flexible))
  const nameOf = (participant: Participant, index: number) =>
    joinName(participant.firstName, participant.lastName) || `Participant ${index + 1}`
  // Choosing person by person answers for everyone: a bib left untouched stays "without".
  const toggleOne = (participantId: string, checked: boolean) => {
    participants.forEach((participant) => {
      if (participant.id === participantId) onChange(participant.id, checked)
      else if (participant.flexible === undefined) onChange(participant.id, false)
    })
  }

  return (
    <div
      id={FLEXIBLE_SECTION_ID}
      tabIndex={-1}
      className={cn('space-y-3 rounded-2xl outline-none', error && 'ring-2 ring-destructive ring-offset-4 ring-offset-background')}
    >
      <div>
        <h3 className="text-base font-semibold">Un imprévu avant l&apos;événement ?</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Pour {formatFee()}{total > 1 ? ' par billet' : ''}, tu récupères ton argent si tu ne peux pas venir.
        </p>
      </div>

      <div role="group" aria-label="Billet flexible" className="grid gap-3 md:grid-cols-2">
        <ChoiceCard
          id={total === 1 ? `${participants[0]?.id}-flexible` : undefined}
          selected={mode === 'with'}
          title="Billet flexible"
          badge="Recommandé"
          price={`+${formatFee()}${total > 1 ? ' / billet' : ''}`}
          points={[
            {
              ok: true,
              text: `Un imprévu ? Annule en quelques clics et récupère ${
                refundCents ? `${formatAmount(refundCents, currency)}, le prix de ${total > 1 ? 'tes billets' : 'ton billet'}` : 'le prix de ton billet'
              }, jusqu'à ${FLEXIBLE_REFUND_DEADLINE_DAYS} jours avant l'événement.`,
            },
            { ok: true, text: 'Aucun justificatif, aucune explication à fournir.' },
            { ok: false, text: 'Les frais de l\u2019option ne sont pas remboursés, et elle est perdue si le billet est transféré.' },
          ]}
          onSelect={() => {
            setAll(true)
            setShowList(false)
          }}
        />
        <ChoiceCard
          id="checkout-flexible-none"
          selected={mode === 'without'}
          title="Sans option"
          price="0 €"
          points={[
            { ok: false, text: 'Inscription définitive : si tu ne peux pas venir, tu perds le prix du billet, quelle qu\u2019en soit la raison.' },
            { ok: false, text: `Tu peux transférer ton dossard à quelqu\u2019un d\u2019autre, mais c\u2019est ${formatTransferFee(TICKET_TRANSFER_FEE_CENTS)} de frais, sans remboursement.` },
            { ok: false, text: 'Aucune modification possible sur ton billet, pas de changement de format de course.' },
          ]}
          onSelect={() => {
            setAll(false)
            setShowList(false)
          }}
        />
      </div>

      {error ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}

      {total > 1 ? (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setShowList((open) => !open)}
            aria-expanded={showList || mode === 'some'}
            className="min-h-11 text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            {showList || mode === 'some' ? 'Masquer le choix par personne' : 'Choisir personne par personne'}
          </button>
          {showList || mode === 'some' ? (
            <ul className={cn('divide-y divide-border', total > LONG_LIST && 'max-h-96 overflow-y-auto pr-1')}>
              {participants.map((participant, index) => (
                <li key={participant.id} className="py-3">
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                    <Checkbox
                      id={`${participant.id}-flexible`}
                      checked={participant.flexible === true}
                      onCheckedChange={(checked) => toggleOne(participant.id, checked === true)}
                    />
                    <span className="min-w-0 flex-1 truncate">{nameOf(participant, index)}</span>
                    <span className="shrink-0 text-muted-foreground">{formatFee()}</span>
                  </label>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
