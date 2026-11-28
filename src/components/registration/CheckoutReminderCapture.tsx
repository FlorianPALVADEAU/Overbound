'use client'

import { useState, type FormEvent } from 'react'
import { BellRing, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { REMINDER_CONSENT_TEXT } from '@/lib/checkout/reminder'

interface CheckoutReminderCaptureProps {
  eventId: string
  /** The ticket the visitor was looking at: the email brings them back to it. */
  ticketId: string | null
  defaultEmail?: string | null
}

type Status = 'idle' | 'sending' | 'done' | 'error'

/**
 * "Not now": the visitor asks, on purpose, for one email to come back later. Closed by default and
 * quiet, so it never competes with the pay button; the consent sentence sits right under the field.
 */
export default function CheckoutReminderCapture({ eventId, ticketId, defaultEmail }: CheckoutReminderCaptureProps) {
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState(defaultEmail ?? '')
  const [status, setStatus] = useState<Status>('idle')

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setStatus('sending')
    try {
      const response = await fetch('/api/checkout/reminder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId, ticketId, email }),
      })
      setStatus(response.ok ? 'done' : 'error')
    } catch {
      setStatus('error')
    }
  }

  if (status === 'done') {
    return (
      <p role="status" className="flex items-start gap-2 rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
        <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
        C&apos;est noté. Tu recevras un seul email dans quelques heures pour reprendre ton inscription.
      </p>
    )
  }

  if (!open) {
    return (
      <Button type="button" variant="link" className="min-h-11 w-full text-muted-foreground" onClick={() => setOpen(true)}>
        <BellRing aria-hidden="true" />
        Pas le temps ? Reçois un rappel par email
      </Button>
    )
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-border bg-card p-4">
      <label htmlFor="checkout-reminder-email" className="text-sm font-semibold">
        Ton email pour reprendre plus tard
      </label>
      <Input
        id="checkout-reminder-email"
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        placeholder="toi@exemple.fr"
        className="h-11"
      />
      <p className="text-xs text-muted-foreground">{REMINDER_CONSENT_TEXT}</p>
      {status === 'error' ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          Impossible d&apos;enregistrer ta demande, vérifie l&apos;adresse et réessaie.
        </p>
      ) : null}
      <Button type="submit" size="cta" variant="outline" className="w-full" disabled={status === 'sending'}>
        {status === 'sending' ? 'Envoi…' : 'Me rappeler'}
      </Button>
    </form>
  )
}
