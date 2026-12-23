'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useMyGroup } from '@/app/api/groups/groupQueries'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { usePendingInvite } from '@/hooks/registration/usePendingInvite'
import { GroupInviteBanner } from './GroupInviteBanner'
import { useAddToCartTracking } from '@/hooks/registration/useAddToCartTracking'
import { flexibleRefundPreviewCents } from '@/lib/checkout/flexibleRefundPreview'
import { trackCheckoutStep } from '@/lib/analytics/checkoutEvents'
import { useCheckoutStepTracking } from '@/hooks/registration/useCheckoutStepTracking'
import { useCheckoutConsents } from '@/hooks/registration/useCheckoutConsents'
import { useCheckoutDraft } from '@/hooks/registration/useCheckoutDraft'
import { useCheckoutOrderLines } from '@/hooks/registration/useCheckoutOrderLines'
import { useCheckoutSubmission } from '@/hooks/registration/useCheckoutSubmission'
import { useCheckoutValidation } from '@/hooks/registration/useCheckoutValidation'
import { useOrderPricing } from '@/hooks/registration/useOrderPricing'
import { useParticipants } from '@/hooks/registration/useParticipants'
import { usePaymentIntent } from '@/hooks/registration/usePaymentIntent'
import { usePromoCode } from '@/hooks/registration/usePromoCode'
import { useRegistrationDraftSync } from '@/hooks/registration/useRegistrationDraftSync'
import { useSeatHold } from '@/hooks/registration/useSeatHold'
import { useTicketSelections } from '@/hooks/registration/useTicketSelections'
import { useUpsells } from '@/hooks/registration/useUpsells'
import { checkoutNudges } from '@/lib/checkout/checkoutNudges'
import { minorParticipantNames } from '@/lib/checkout/minorParticipants'
import { ADULT_AGE } from '@/lib/checkout/participantAge'
import { birthDateRefusals } from '@/lib/checkout/ageRefusals'
import { isOpenFormatTicket } from '@/lib/openSas'
import { groupDiscountLabel } from '@/lib/orderPricing/groupDiscount'
import { pricingErrorMessage, promoRejectionMessage } from '@/lib/orderPricing'
import CheckoutReminderCapture from './CheckoutReminderCapture'
import ConfirmationStep from './ConfirmationStep'
import FlexibleTicketOption from './FlexibleTicketOption'
import InlineAuthStep from './InlineAuthStep'
import OptionsStep from './OptionsStep'
import { PatchUnlocked } from '@/components/patch/PatchUnlocked'
import OrderSummarySidebar from './OrderSummarySidebar'
import ParticipantsStep from './ParticipantsStep'
import PaymentSection, { type CardPaymentHandle } from './PaymentSection'
import RegistrationHeader from './RegistrationHeader'
import RegistrationPaymentBar, { PayButton } from './RegistrationPaymentBar'
import RegistrationSection from './RegistrationSection'
import SeatHoldNotice from './SeatHoldNotice'
import { OrderLines } from './summary'
import TicketSelectionStep from './TicketSelectionStep'
import type { MultiStepEventRegistrationProps } from './types'

/** Stripe refuses to charge less than 50 cents: below it the order is free or priced wrongly. */
const MIN_CARD_AMOUNT_CENTS = 50

/** The checkout page: it wires the steps together and holds no business rule of its own. */
export default function MultiStepEventRegistration({
  event,
  tickets,
  eventPriceTiers = [],
  tierRegistrationCounts = {},
  upsells,
  user,
  availableSpots,
  tshirtOffer = null,
  initialTicketId = null,
  initialWaveIndex = null,
  inviteCode = null,
}: MultiStepEventRegistrationProps) {
  const queryClient = useQueryClient()
  const { data: myGroup } = useMyGroup({ enabled: Boolean(user) })
  const suppressEmptyParticipantsSyncRef = useRef(false)
  const participantsSectionRef = useRef<HTMLElement>(null)
  const cardPaymentRef = useRef<CardPaymentHandle>(null)
  const [authReason, setAuthReason] = useState<'payment' | 'group' | null>(null)
  const pendingInvite = usePendingInvite(inviteCode)
  const currency = (tickets.find((ticket) => ticket.currency)?.currency ?? 'eur').toLowerCase()

  const { ticketSelections, setTicketSelections, ticketMap, selectedTicketSlots, totalParticipants, handleTicketQuantityChange } =
    useTicketSelections(tickets)
  const {
    participants,
    setParticipants,
    handleParticipantChange,
    handleWaveSelection,
    handleCompanionToggle,
    handleCompanionWaveSelection,
  } = useParticipants(selectedTicketSlots, user, suppressEmptyParticipantsSyncRef)
  const upsellState = useUpsells(upsells, selectedTicketSlots, participants, currency)
  const promo = usePromoCode(event.id)
  const { consents, setConsent, setSignature } = useCheckoutConsents()

  const flexibleBySlot = useMemo(() => participants.map((participant) => participant.flexible === true), [participants])
  const companionBySlot = useMemo(() => participants.map((participant) => participant.companion === true), [participants])
  const checkout = useOrderPricing(
    {
      ticketSlots: selectedTicketSlots,
      flexibleBySlot,
      companionBySlot,
      tickets,
      tiers: eventPriceTiers,
      tierRegistrationCounts,
      upsells,
      selectedUpsells: upsellState.selectedUpsells,
      appliedPromos: promo.appliedPromos,
    },
    currency,
  )
  const amountKey = JSON.stringify([
    ticketSelections,
    upsellState.selectedUpsells,
    promo.appliedPromos.map((p) => p.code),
    flexibleBySlot,
    participants.map((p) => (p.companion === true ? (p.companionWaveIndex ?? 0) : null)),
  ])
  const { payment, isCreating, preparePayment } = usePaymentIntent(event, amountKey)
  const summary = payment.pricing ?? checkout.summary

  const groupAnchor = useMemo(
    () =>
      myGroup && myGroup.anchor_event_id === event.id && myGroup.anchor_wave_index != null && myGroup.anchor_start_time
        ? {
            waveIndex: myGroup.anchor_wave_index,
            startTime: myGroup.anchor_start_time,
          }
        : null,
    [myGroup, event.id],
  )
  const needsGroupAttestation = participants.length > 1
  const minorNames = useMemo(
    () =>
      minorParticipantNames(participants, {
        eventDate: event.date,
        minimumAge: event.minimum_age ?? ADULT_AGE,
        ticketIsOpenFormat: (ticketId) => {
          const ticket = ticketMap[ticketId]
          return ticket ? isOpenFormatTicket(ticket.name, ticket.race?.name) : false
        },
      }),
    [participants, event.date, event.minimum_age, ticketMap],
  )
  const needsMinorAttestation = minorNames.length > 0

  // Known as soon as a birth date is typed: a refused participant locks the rest of the registration.
  const ageRefusals = useMemo(
    () =>
      birthDateRefusals(participants, {
        eventDate: event.date,
        minimumAge: event.minimum_age ?? ADULT_AGE,
        ticketIsOpenFormat: (ticketId) => {
          const ticket = ticketMap[ticketId]
          return ticket ? isOpenFormatTicket(ticket.name, ticket.race?.name) : false
        },
      }),
    [participants, event.date, event.minimum_age, ticketMap],
  )

  const { validation, showErrors, revealErrors } = useCheckoutValidation({
    participants,
    ticketCount: totalParticipants,
    eventDate: event.date,
    minimumAge: event.minimum_age,
    ticketMap,
    hasGroupAnchor: Boolean(groupAnchor),
    consents,
    needsGroupAttestation,
    needsMinorAttestation,
    tshirtOffer,
  })

  const completeById = useMemo(
    () => Object.fromEntries(Object.entries(validation.participantErrors).map(([id, errors]) => [id, Object.keys(errors).length === 0])),
    [validation.participantErrors],
  )

  const draft = useCheckoutDraft({
    eventId: event.id,
    user,
    ticketSelections,
    participants,
    selectedUpsells: upsellState.selectedUpsells,
    appliedPromos: promo.appliedPromos,
    ambassadorReferralCode: promo.ambassadorReferralCode,
    groupId: myGroup?.id ?? null,
    summary,
    clientSecret: payment.clientSecret,
    paymentIntentId: payment.paymentIntentId,
    consents,
    needsGroupAttestation,
    needsMinorAttestation,
  })
  useRegistrationDraftSync(
    draft,
    {
      setTicketSelections,
      setParticipants,
      setSelectedUpsells: upsellState.setSelectedUpsells,
      setAppliedPromos: promo.setAppliedPromos,
    },
    initialTicketId,
    tickets.map((ticket) => ticket.id),
    suppressEmptyParticipantsSyncRef,
  )

  // Bibs and OPEN companion bibs each take a seat: that is what the server holds for 15 minutes.
  const seatCount = totalParticipants + participants.filter((participant) => participant.companion === true).length
  const seatHold = useSeatHold(event.id, seatCount)

  const submission = useCheckoutSubmission({
    eventSlug: event.slug,
    draft,
    validation,
    isSignedIn: Boolean(user),
    revealErrors,
    requestSignIn: () => setAuthReason('payment'),
    cardPayment: cardPaymentRef,
    onOrderPlaced: seatHold.release,
    preparedPayment:
      payment.clientSecret && payment.paymentIntentId && payment.pricing
        ? {
            kind: 'stripe',
            clientSecret: payment.clientSecret,
            paymentIntentId: payment.paymentIntentId,
            pricing: payment.pricing,
          }
        : null,
    preparePayment,
  })

  const lines = useCheckoutOrderLines(summary, upsellState.upsellSummaryItems, {
    tickets,
    tiers: eventPriceTiers,
    upsells,
    participants,
  })
  const pricingNotices = [
    ...(checkout.error ? [pricingErrorMessage(checkout.error)] : []),
    ...(checkout.pricing?.rejections ?? []).map(promoRejectionMessage),
  ]
  const sellingTier = eventPriceTiers.find((tier) => tier.id === checkout.sellingTierId) ?? null
  const formatCounts = selectedTicketSlots.reduce(
    (counts, ticketId) => {
      const ticket = ticketMap[ticketId]
      if (ticket) counts[isOpenFormatTicket(ticket.name, ticket.race?.name) ? 'open' : 'ranked'] += 1
      return counts
    },
    { open: 0, ranked: 0 },
  )
  const nudges = checkoutNudges({ formatCounts })
  const upsellCount = upsellState.upsellSummaryItems.reduce((sum, item) => sum + item.quantity, 0)
  const hasFlexible = flexibleBySlot.some(Boolean)
  const isBusy = isCreating || submission.isSubmitting || authReason !== null

  useAddToCartTracking({
    event,
    ticketSelections,
    participantCount: totalParticipants,
    totalCents: summary.totalDue,
    currency,
  })

  useCheckoutStepTracking({
    event,
    participantsDone: totalParticipants > 0 && validation.sections.participants,
    consentDone: totalParticipants > 0 && validation.sections.confirmation,
  })

  // Apply the SAS chosen on the event page once, to the participant holding that ticket.
  const initialWaveAppliedRef = useRef(false)
  useEffect(() => {
    if (initialWaveAppliedRef.current || !initialWaveIndex || !initialTicketId) return
    const target = participants.find((participant) => participant.ticketId === initialTicketId)
    if (!target) return
    initialWaveAppliedRef.current = true
    handleWaveSelection(target.id, initialWaveIndex)
  }, [participants, initialWaveIndex, initialTicketId, handleWaveSelection])

  // Guide the visitor to the participants the first time a ticket is chosen.
  const hasScrolledRef = useRef(false)
  useEffect(() => {
    if (hasScrolledRef.current || totalParticipants === 0) return
    hasScrolledRef.current = true
    participantsSectionRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    })
  }, [totalParticipants])

  // Signed in from the dialog: close it; the submission resumes on its own when it was for paying.
  useEffect(() => {
    if (user) setAuthReason(null)
  }, [user])

  const handleAuthenticated = () => {
    // The page keys this query by the route param (slug or id): match it on its marker.
    void queryClient.invalidateQueries({
      predicate: (query) => query.queryKey[0] === 'events' && query.queryKey[2] === 'register-data',
    })
  }

  const holdNotice = <SeatHoldNotice hold={seatHold.state} onExpire={seatHold.markExpired} />
  const payButton = <PayButton className="w-full" isBusy={isBusy} onPayment={submission.submit} />
  const hasUpsells = upsells.length > 0

  return (
    <section className="mx-auto w-full space-y-8 pb-28 pt-6 lg:pb-12">
      <RegistrationHeader event={event} availableSpots={availableSpots} />

      {pendingInvite.code ? (
        <GroupInviteBanner
          inviteCode={pendingInvite.code}
          isSignedIn={Boolean(user)}
          onRequestSignIn={() => setAuthReason('group')}
          onDismiss={pendingInvite.dismiss}
        />
      ) : null}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start xl:gap-12">
        <div className="min-w-0 space-y-6">
          <div className="divide-y divide-border">
            <RegistrationSection index={1} title="Tes billets" isComplete={validation.sections.tickets}>
              <TicketSelectionStep
                tickets={tickets}
                ticketSelections={ticketSelections}
                onTicketQuantityChange={handleTicketQuantityChange}
                defaultCurrency={currency}
                sellingTier={sellingTier}
                availableSpots={availableSpots}
                showErrors={showErrors}
                minimumAge={event.minimum_age ?? 18}
              />
            </RegistrationSection>

            {totalParticipants > 0 ? (
              <RegistrationSection
                index={2}
                title={totalParticipants > 1 ? 'Les participants' : 'Le participant'}
                isComplete={validation.sections.participants}
                sectionRef={participantsSectionRef}
              >
                <ParticipantsStep
                  eventId={event.id}
                  participants={participants}
                  ticketMap={ticketMap}
                  onFieldChange={handleParticipantChange}
                  onWaveSelect={handleWaveSelection}
                  errorsByParticipant={showErrors ? validation.participantErrors : {}}
                  completeById={completeById}
                  groupAnchor={groupAnchor}
                  eventDate={event.date}
                  birthDateRefusals={ageRefusals}
                  currency={currency}
                  onCompanionToggle={handleCompanionToggle}
                  onCompanionWaveSelect={handleCompanionWaveSelection}
                  tshirtOffer={tshirtOffer}
                />
              </RegistrationSection>
            ) : null}

            {totalParticipants > 0 ? (
              <div className="py-6">
                <CheckoutReminderCapture
                  eventId={event.id}
                  ticketId={Object.entries(ticketSelections).find(([, quantity]) => quantity > 0)?.[0] ?? null}
                  defaultEmail={user?.email ?? null}
                  onRequested={() => trackCheckoutStep({ eventId: event.id, eventSlug: event.slug, eventTitle: event.title }, 'reminder_requested')}
                />
              </div>
            ) : null}

            {totalParticipants > 0 && hasUpsells ? (
              <RegistrationSection index={3} title="Options" optional>
                <OptionsStep
                  upsells={upsells}
                  selectedUpsells={upsellState.selectedUpsells}
                  participants={participants}
                  defaultCurrency={currency}
                  onSetForParticipant={upsellState.setUpsellForParticipant}
                  onSetForAll={upsellState.setUpsellForAll}
                  onClear={upsellState.clearUpsell}
                  onSizeForAll={upsellState.setUpsellSizeForAll}
                />
              </RegistrationSection>
            ) : null}

            {totalParticipants > 0 ? (
              <RegistrationSection index={hasUpsells ? 4 : 3} title="Décharge et signature" isComplete={validation.sections.confirmation}>
                <ConfirmationStep
                    disclaimerAccepted={consents.disclaimerAccepted}
                    rulebookAccepted={consents.rulebookAccepted}
                    signatureImage={consents.signatureImage}
                    showErrors={showErrors}
                    onDisclaimerAcceptedChange={(checked) => {
                      // One checkbox records both proofs the API stores: waiver read, waiver accepted.
                      setConsent('disclaimerRead')(checked)
                      setConsent('disclaimerAccepted')(checked)
                    }}
                    onRulebookAcceptedChange={setConsent('rulebookAccepted')}
                    onSignatureChange={setSignature}
                    groupAttestation={needsGroupAttestation ? consents.groupAttestation : undefined}
                    onGroupAttestationChange={setConsent('groupAttestation')}
                    minorAttestation={needsMinorAttestation ? consents.minorAttestation : undefined}
                    minorNames={minorNames}
                    onMinorAttestationChange={setConsent('minorAttestation')}
                  />
              </RegistrationSection>
            ) : null}

            {totalParticipants > 0 ? (
              <div className="py-6">
                <FlexibleTicketOption
                  participants={participants}
                  onChange={(participantId, flexible) => handleParticipantChange(participantId, 'flexible', flexible)}
                  refundCents={flexibleRefundPreviewCents(lines)}
                  currency={summary.currency}
                  error={showErrors ? validation.flexibleError : null}
                />
              </div>
            ) : null}

            {totalParticipants > 0 && summary.totalDue >= MIN_CARD_AMOUNT_CENTS ? (
              <RegistrationSection index={hasUpsells ? 5 : 4} title="Paiement">
                <PaymentSection ref={cardPaymentRef} amountCents={summary.totalDue} currency={summary.currency} />
              </RegistrationSection>
            ) : null}
          </div>
        </div>

        {/* Always in view while the form scrolls; scrolls on its own if taller than the screen. */}
        <aside className="min-w-0 lg:sticky lg:top-6 lg:max-h-[calc(100dvh-3rem)] lg:self-start lg:overflow-y-auto">
          <OrderSummarySidebar
            lines={lines}
            totalCents={summary.totalDue}
            currency={summary.currency}
            hasFlexible={hasFlexible}
            ticketCount={totalParticipants}
            upsellCount={upsellCount}
            groupDiscountLabels={summary.groupDiscount?.applied ? summary.groupDiscount.lines.map(groupDiscountLabel) : []}
            nudges={nudges}
            holdNotice={holdNotice}
            gift={<PatchUnlocked count={totalParticipants} />}
            pricingNotices={pricingNotices}
            appliedPromos={promo.appliedPromos}
            promoInput={promo.promoInput}
            promoError={promo.promoError}
            onPromoInputChange={promo.setPromoInput}
            onValidatePromo={promo.validatePromoCode}
            onRemovePromo={promo.removePromo}
            submissionMessage={submission.message}
            payAction={payButton}
          />
        </aside>
      </div>

      {seatHold.state.status !== 'none' ? (
        <div className="fixed inset-x-0 top-0 z-50 bg-background pt-[env(safe-area-inset-top)] lg:hidden">
          <SeatHoldNotice hold={seatHold.state} onExpire={seatHold.markExpired} compact />
        </div>
      ) : null}

      <RegistrationPaymentBar
        totalCents={summary.totalDue}
        currency={summary.currency}
        ticketCount={totalParticipants}
        upsellCount={upsellCount}
        detail={
          lines.length > 0 ? (
            <>
              <OrderLines lines={lines} currency={summary.currency} />
              <PatchUnlocked count={totalParticipants} />
            </>
          ) : undefined
        }
        hasFlexible={hasFlexible}
        isBusy={isBusy}
        submissionMessage={submission.message}
        onPayment={submission.submit}
      />

      <Dialog open={authReason !== null} onOpenChange={(open) => !open && setAuthReason(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogTitle className="sr-only">Connexion requise</DialogTitle>
          <InlineAuthStep onAuthenticated={handleAuthenticated} />
        </DialogContent>
      </Dialog>
    </section>
  )
}
