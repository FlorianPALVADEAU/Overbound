import { useEffect, useRef } from 'react'
import { trackCheckoutStep, type CheckoutStep } from '@/lib/analytics/checkoutEvents'

interface CheckoutStepArgs {
  event: { id: string; slug: string; title: string }
  participantsDone: boolean
  consentDone: boolean
}

/** Sends each funnel step once per visit, the first time its section becomes valid. */
export function useCheckoutStepTracking({ event, participantsDone, consentDone }: CheckoutStepArgs) {
  const sentRef = useRef(new Set<CheckoutStep>())

  useEffect(() => {
    const reached: CheckoutStep[] = []
    if (participantsDone) reached.push('participants_done')
    if (consentDone) reached.push('consent_done')
    for (const step of reached) {
      if (sentRef.current.has(step)) continue
      sentRef.current.add(step)
      trackCheckoutStep({ eventId: event.id, eventSlug: event.slug, eventTitle: event.title }, step)
    }
  }, [participantsDone, consentDone, event.id, event.slug, event.title])
}
