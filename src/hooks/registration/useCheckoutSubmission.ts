import { useEffect, useRef, useState, type RefObject } from 'react'
import { useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import type { CardPaymentHandle } from '@/components/registration/PaymentSection'
import type { CheckoutValidation } from '@/lib/checkout/checkoutValidation'
import { createRegistrations, registrationSuccessPath } from '@/lib/checkout/registrationApi'
import { clearPendingPayment, readPendingPayment, resolvePaymentReturn, savePendingPayment } from '@/lib/checkout/pendingPayment'
import { buildRegistrationRequest, isSignedDraft } from '@/lib/checkout/registrationRequest'
import { useRegistrationStore, type RegistrationDraft } from '@/store/useRegistrationStore'
import type { PreparedPayment } from './usePaymentIntent'

/** Payments being resumed after a redirect: a remount of the page must not register the same order twice. */
const resumingPayments = new Set<string>()

export type SubmissionMessage = { type: 'error' | 'success'; text: string } | null

interface CheckoutSubmissionArgs {
  eventSlug: string
  draft: RegistrationDraft
  validation: CheckoutValidation
  isSignedIn: boolean
  revealErrors: () => void
  requestSignIn: () => void
  /** The PaymentIntent already prepared for this exact amount, if any. */
  preparedPayment: PreparedPayment | null
  /** The card form of the page; null while the order has nothing to pay. */
  cardPayment: RefObject<CardPaymentHandle | null>
  /** Called once the order is placed, to give the held seats back. */
  onOrderPlaced?: () => void
  preparePayment: (draft: Parameters<typeof buildRegistrationRequest>[0] & { userEmail: string }) => Promise<PreparedPayment>
}

/**
 * What happens on "Payer": check the form, sign in if needed, then either
 * check the card, create the PaymentIntent, charge, then register the bibs: one page, one click.
 */
export function useCheckoutSubmission(args: CheckoutSubmissionArgs) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const saveDraft = useRegistrationStore((state) => state.setDraft)
  const clearDraft = useRegistrationStore((state) => state.clear)
  const [message, setMessage] = useState<SubmissionMessage>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const payAfterSignInRef = useRef(false)
  /** Set once Stripe took the money, so a failed registration is retried without charging again. */
  const paidIntentIdRef = useRef<string | null>(null)

  const submit = async () => {
    const { draft, validation } = args
    if (!validation.sections.tickets || !validation.sections.participants) {
      args.revealErrors()
      setMessage({ type: 'error', text: 'Il manque des informations : on t’amène au premier champ à compléter.' })
      return
    }
    if (!args.isSignedIn || !isSignedDraft(draft) || !draft.userEmail) {
      payAfterSignInRef.current = true
      args.requestSignIn()
      return
    }
    if (!validation.isValid) {
      args.revealErrors()
      setMessage({ type: 'error', text: 'Lis et accepte la décharge et le règlement, puis signe.' })
      return
    }

    setMessage(null)
    setIsSubmitting(true)
    try {
      const signed = { ...draft, userEmail: draft.userEmail }
      const card = args.cardPayment.current

      if (!paidIntentIdRef.current) {
        const cardProblem = card ? await card.validate() : null
        if (cardProblem) return setMessage({ type: 'error', text: cardProblem })

        const payment = args.preparedPayment ?? (await args.preparePayment(signed))
        if (payment.kind === 'free') {
          const outcome = await createRegistrations(
            buildRegistrationRequest(signed, { paymentIntentId: payment.paymentIntentId, freeOrderMetadata: payment.freeOrderMetadata }),
          )
          if (!outcome.ok) return setMessage({ type: 'error', text: outcome.message })
          args.onOrderPlaced?.()
          clearDraft()
          router.replace(registrationSuccessPath(args.eventSlug, outcome.registrationId))
          return
        }
        if (!card) return setMessage({ type: 'error', text: 'Le formulaire de paiement n’est pas disponible. Recharge la page.' })

        saveDraft({ ...signed, paymentIntentId: payment.paymentIntentId, clientSecret: payment.clientSecret, summary: payment.pricing })
        // A redirect-based method (Klarna) leaves this page: keep what is needed to register the bibs on return.
        savePendingPayment(buildRegistrationRequest(signed, { paymentIntentId: payment.paymentIntentId }))
        const charge = await card.confirm(payment.clientSecret)
        if (!charge.ok) return setMessage({ type: 'error', text: charge.message })
        paidIntentIdRef.current = charge.paymentIntentId
      }

      const outcome = await createRegistrations(buildRegistrationRequest(signed, { paymentIntentId: paidIntentIdRef.current }))
      if (!outcome.ok) {
        return setMessage({
          type: 'error',
          text: `${outcome.message} Ton paiement est bien reçu : réessaie, ou contacte contact@overbound-race.com si ton billet n'apparaît pas dans ton espace.`,
        })
      }
      // The account feed was cached before this purchase: drop it so the new bibs show up right away.
      await queryClient.invalidateQueries({ queryKey: ['account'] })
      args.onOrderPlaced?.()
      clearDraft()
      clearPendingPayment()
      router.replace(registrationSuccessPath(args.eventSlug, outcome.registrationId))
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : 'Impossible de préparer le paiement.' })
    } finally {
      setIsSubmitting(false)
    }
  }

  // Back from a payment site (Klarna): the money may be taken, the bibs are registered here.
  const returnHandledRef = useRef(false)
  useEffect(() => {
    if (returnHandledRef.current) return
    const paymentReturn = resolvePaymentReturn(window.location.search, readPendingPayment())
    if (paymentReturn.kind === 'none') return
    if (paymentReturn.kind === 'resume' && !args.isSignedIn) return // wait for the session
    returnHandledRef.current = true

    if (paymentReturn.kind === 'failed') {
      clearPendingPayment()
      setMessage({ type: 'error', text: 'Le paiement a été refusé ou interrompu. Aucun montant n’a été prélevé : choisis un autre moyen de paiement.' })
      return
    }
    if (paymentReturn.kind === 'processing') {
      setMessage({ type: 'error', text: 'Ton paiement est en cours de confirmation par ta banque. Ne paie pas une seconde fois : tu recevras ton billet par email dès qu’il est validé.' })
      return
    }
    if (paymentReturn.kind === 'lost') {
      setMessage({ type: 'error', text: `Ton paiement est bien reçu (${paymentReturn.paymentIntentId}), mais nous ne retrouvons pas ton inscription sur cet appareil. Écris à contact@overbound-race.com avec cette référence, nous la finalisons.` })
      return
    }

    if (resumingPayments.has(paymentReturn.request.paymentIntentId)) return
    resumingPayments.add(paymentReturn.request.paymentIntentId)
    setIsSubmitting(true)
    void createRegistrations(paymentReturn.request)
      .then(async (outcome) => {
        if (!outcome.ok) {
          resumingPayments.delete(paymentReturn.request.paymentIntentId)
          returnHandledRef.current = false
          return setMessage({
            type: 'error',
            text: `${outcome.message} Ton paiement est bien reçu : recharge la page pour réessayer, ou contacte contact@overbound-race.com si ton billet n'apparaît pas dans ton espace.`,
          })
        }
        await queryClient.invalidateQueries({ queryKey: ['account'] })
        args.onOrderPlaced?.()
        clearDraft()
        clearPendingPayment()
        router.replace(registrationSuccessPath(args.eventSlug, outcome.registrationId))
      })
      .finally(() => setIsSubmitting(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once on arrival, again when the session loads
  }, [args.isSignedIn])

  // A guest who signs in to pay goes on to payment without clicking again.
  useEffect(() => {
    if (args.isSignedIn && payAfterSignInRef.current) {
      payAfterSignInRef.current = false
      void submit()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- resume once, when the visitor becomes signed in
  }, [args.isSignedIn])

  return { submit, message, isSubmitting }
}
