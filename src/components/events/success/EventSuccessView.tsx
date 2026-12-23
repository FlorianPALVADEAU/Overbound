'use client'

import Link from 'next/link'
import { Calendar, ChevronDown, Clock, Mail, MapPin, Gift, Shirt, Trophy, Users } from 'lucide-react'
import { earnsPatch } from '@/lib/patchOffer'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatClockTimeParis } from '@/lib/dateTime'
import { PurchaseCelebration } from './PurchaseCelebration'

export interface SuccessOrderRegistration {
  created_at?: string | null
  companion_of?: string | null
  id: string
  email: string | null
  race_format: string | null
  start_time: string | null
  /** From the signed waiver; null when unknown. */
  first_name?: string | null
  ticket: { id: string; name: string } | null
}

export interface SuccessRegistration {
  id: string
  start_time?: string | null
  assignment_constraint_breached?: boolean | null
  event: { id: string; slug: string; title: string; subtitle?: string | null; date: string; location: string }
  ticket: {
    id: string
    name: string
    race?: { name: string; difficulty: number; distance_km: number } | null
  } | null
  order: { id: string; amount_total: number; currency: string }
}

interface EventSuccessViewProps {
  registration: SuccessRegistration
  /** Every registration of the order (a group purchase can hold many). */
  registrations: SuccessOrderRegistration[]
  eventSlug: string
  /** Free T-shirts won by this order. */
  tshirtWinners?: number
  hasFirstName: boolean
  /** Dev preview only. */
  preview?: boolean
}

const formatPrice = (priceInCents: number, currency: string) =>
  (priceInCents / 100).toLocaleString('fr-FR', { style: 'currency', currency: currency.toUpperCase() })

const getDifficultyColor = (difficulty: number) => {
  if (difficulty <= 3) return 'bg-green-100 text-green-800'
  if (difficulty <= 6) return 'bg-yellow-100 text-yellow-800'
  return 'bg-destructive/15 text-destructive'
}

// Label / value row that never forces horizontal scroll on narrow screens.
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="shrink-0">{label}</span>
      <span className="min-w-0 break-words text-right">{children}</span>
    </div>
  )
}

export function EventSuccessView({
  registration,
  registrations,
  eventSlug,
  tshirtWinners = 0,
  hasFirstName,
  preview = false,
}: EventSuccessViewProps) {
  const patchCount = registrations.filter(earnsPatch).length
  const teamSize = Math.max(registrations.length, 1)
  const isGroup = teamSize > 1
  const startTimeLabel = formatClockTimeParis(registration.start_time)
  const assignmentBreached = Boolean(registration.assignment_constraint_breached)

  return (
    <main className="min-h-screen overflow-x-clip bg-background">
      <div className="container relative mx-auto max-w-4xl px-4 py-6 sm:px-6">
        <div className="mb-6 text-center">
          <h1 className="mb-2 text-balance break-words text-3xl font-display font-bold uppercase text-foreground sm:text-4xl lg:text-5xl">
            C'EST DANS LA POCHE ! 🎉
          </h1>
          <p className="text-base font-medium text-muted-foreground sm:text-lg">
            {isGroup ? `Vos ${teamSize} places sont confirmées.` : 'Tu es officiellement inscrit·e.'}{' '}
            <span className="text-primary">Prépare-toi à te dépasser.</span>
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <Badge className="bg-green-500 text-xs font-semibold">Paiement validé</Badge>
            <Badge variant="outline" className="text-xs font-semibold">
              {isGroup ? `${teamSize} places confirmées` : 'Place confirmée'}
            </Badge>
          </div>
        </div>

        <div className="mb-10">
          <PurchaseCelebration
            registrationId={registration.id}
            eventSlug={eventSlug}
            eventTitle={registration.event.title}
            hasFirstName={hasFirstName}
            preview={preview}
            previewTeamSize={preview ? teamSize : undefined}
            participants={isGroup ? registrations : undefined}
            ticketsHref={isGroup ? '/account' : `/account?ticket=${registration.id}`}
            ticketsLabel={isGroup ? `Voir mes ${teamSize} billets` : 'Voir mon billet'}
          />
        </div>

        {patchCount > 0 ? (
          <p className="mb-6 flex items-center justify-center gap-2 text-center text-sm font-semibold">
            <Gift aria-hidden className="size-4 shrink-0 text-primary" />
            {patchCount > 1 ? `${patchCount} patchs velcro offerts` : 'Patch velcro offert'} : à retirer avec ton dossard.
          </p>
        ) : null}

        {tshirtWinners > 0 ? (
          <p className="mb-6 flex items-center justify-center gap-2 text-center text-sm font-semibold">
            <Shirt aria-hidden className="size-4 shrink-0 text-primary" />
            {tshirtWinners > 1 ? `${tshirtWinners} T-shirts offerts` : 'T-shirt offert'} : à retirer avec ton dossard.
          </p>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Trophy className="h-5 w-5 shrink-0" />
                {isGroup ? `Vos ${teamSize} inscriptions` : 'Détails de votre inscription'}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div>
                <h3 className="mb-2 break-words text-lg font-semibold">{registration.event.title}</h3>
                {registration.event.subtitle ? (
                  <p className="mb-3 text-muted-foreground">{registration.event.subtitle}</p>
                ) : null}
                <div className="grid gap-3">
                  <div className="flex items-start gap-3">
                    <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span className="min-w-0 break-words">
                      {new Date(registration.event.date).toLocaleDateString('fr-FR', {
                        weekday: 'long',
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      })}
                      {' à '}
                      {new Date(registration.event.date).toLocaleTimeString('fr-FR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="flex items-start gap-3">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span className="min-w-0 break-words">{registration.event.location}</span>
                  </div>
                  {!isGroup && startTimeLabel ? (
                    <div className="flex items-start gap-3">
                      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      <span>Départ prévu : {startTimeLabel}</span>
                    </div>
                  ) : null}
                </div>
              </div>

              {isGroup ? (
                <details className="group border-t pt-4">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-medium [&::-webkit-details-marker]:hidden">
                    <Users className="h-4 w-4 shrink-0" />
                    Participants ({teamSize})
                    <ChevronDown aria-hidden className="ml-auto size-4 transition-transform duration-200 group-open:rotate-180" />
                  </summary>
                  <ul className="mt-2 divide-y">
                    {registrations.map((item, index) => {
                      const itemStart = formatClockTimeParis(item.start_time)
                      return (
                        <li key={item.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5">
                          <span className="min-w-0 text-sm">
                            <span className="block break-all">
                              {index + 1}. {item.email ?? 'Participant'}
                            </span>
                            {item.ticket?.name ? (
                              <span className="block text-xs text-muted-foreground">{item.ticket.name}</span>
                            ) : null}
                          </span>
                          <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                            {item.race_format ? (
                              <Badge variant="outline" className="uppercase">
                                {item.race_format}
                              </Badge>
                            ) : null}
                            {itemStart ? <span>{itemStart}</span> : null}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                </details>
              ) : (
                <div className="border-t pt-4">
                  <h4 className="mb-3 font-medium">Votre format</h4>
                  <div className="space-y-2">
                    <Row label="Ticket :">
                      <span className="font-medium">{registration.ticket?.name}</span>
                    </Row>
                    {registration.ticket?.race ? (
                      <>
                        <Row label="Course :">
                          <Badge
                            variant="outline"
                            className={getDifficultyColor(registration.ticket.race.difficulty)}
                          >
                            {registration.ticket.race.name}
                          </Badge>
                        </Row>
                        <Row label="Distance :">{registration.ticket.race.distance_km} km</Row>
                        <Row label="Difficulté :">{registration.ticket.race.difficulty}/10</Row>
                      </>
                    ) : null}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 border-t pt-4 text-lg font-medium">
                <span>{isGroup ? `Total payé (${teamSize} places) :` : 'Total payé :'}</span>
                <span className="shrink-0 text-primary">
                  {formatPrice(registration.order.amount_total, registration.order.currency)}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card className="min-w-0">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Mail className="h-5 w-5 shrink-0" />
                Et maintenant
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              <p>
                {isGroup
                  ? 'Chaque participant reçoit son billet et les infos de course par e-mail.'
                  : 'Ton billet et les infos de course arrivent par e-mail.'}{' '}
                Tu le retrouves aussi à tout moment dans ton compte.
              </p>
              {!isGroup && startTimeLabel ? (
                <p>Départ prévu à {startTimeLabel}. Présente-toi au minimum 1h avant.</p>
              ) : (
                <p>Arrive en avance le jour J.</p>
              )}
              {assignmentBreached ? (
                <p className="text-amber-700">
                  Ce créneau a été attribué en dehors de ta préférence pour garantir une place.
                </p>
              ) : null}
              <Button asChild variant="outline" size="sm" className="min-h-11">
                <Link href={`/events/${eventSlug}`}>Retour à l'événement</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  )
}
