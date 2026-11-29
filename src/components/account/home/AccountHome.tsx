'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import { useFeaturedEvent } from '@/app/api/events/featured/featuredEventQueries'
import { AccountLinkRow } from '@/components/account/AccountLinkRow'
import { AccountDataBoundary, type AuthenticatedAccountData } from '@/components/account/AccountDataBoundary'
import { AccountScreen } from '@/components/account/AccountScreen'
import { GroupHighlight } from '@/components/account/group/GroupHighlight'
import { TransferReturnNotice } from '@/components/account/tickets/TransferReturnNotice'
import { EventTickets } from '@/components/account/tickets/EventTickets'
import { createTicketContext } from '@/components/account/tickets/ticketPresentation'
import { Button } from '@/components/ui/button'
import { OFFICIAL_RULEBOOK_PDF_PATH, PARENTAL_AUTHORIZATION_PDF_PATH } from '@/constants/registration'
import { getProfileCompletion } from '@/lib/account/profile'
import { groupTicketsByEvent, pickFeaturedGroup } from '@/lib/account/tickets'

function AccountHomeContent({ user, profile, registrations }: AuthenticatedAccountData) {
  const now = useMemo(() => new Date(), [])
  const context = useMemo(() => createTicketContext(user, profile, now), [user, profile, now])
  const groups = useMemo(() => groupTicketsByEvent(registrations, now, user.email), [registrations, now, user.email])
  const featured = pickFeaturedGroup(groups)
  const otherGroups = groups.filter((group) => group !== featured)
  const completion = getProfileCompletion(profile)

  return (
    <AccountScreen>
      <TransferReturnNotice />

      <div className="space-y-8 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-14 lg:space-y-0">
        <div className="space-y-12">
          {featured ? <EventTickets group={featured} context={context} /> : <NothingToRun hasHistory={groups.length > 0} />}
          {otherGroups.map((group) => (
            <div key={group.key} className="border-t border-border pt-10">
              <EventTickets group={group} context={context} heading="h2" />
            </div>
          ))}
          <p className="border-t border-border pt-5 text-sm text-muted-foreground">
            <Link href={OFFICIAL_RULEBOOK_PDF_PATH} target="_blank" className="font-semibold text-foreground underline-offset-4 hover:underline">
              Règlement officiel
            </Link>{' '}
            (PDF)
            {' · '}
            <Link href={PARENTAL_AUTHORIZATION_PDF_PATH} target="_blank" className="font-semibold text-foreground underline-offset-4 hover:underline">
              Autorisation parentale
            </Link>{' '}
            (PDF, participants de 16 ou 17 ans)
          </p>
        </div>

        <aside className="space-y-8 lg:sticky lg:top-24">
          <GroupHighlight />

          {!completion.isComplete ? (
            <AccountLinkRow
              href="/account/profile"
              title="Complète ton profil"
              detail={`Il manque : ${completion.missing.map((item) => item.label).join(', ')}`}
              emphasis
            />
          ) : null}
        </aside>
      </div>
    </AccountScreen>
  )
}

/** Client entry point: the server page cannot pass a render function across the boundary. */
export function AccountHome() {
  return <AccountDataBoundary>{(data) => <AccountHomeContent {...data} />}</AccountDataBoundary>
}

/** No bib to show: either nothing bought yet, or only finished editions. */
function NothingToRun({ hasHistory }: { hasHistory: boolean }) {
  const { data } = useFeaturedEvent()
  const next = data?.event ?? null

  return (
    <div className="space-y-5 py-6">
      <h1 className="text-balance text-display-md font-display font-bold uppercase leading-[0.95] tracking-tight md:text-5xl">
        {hasHistory ? 'Pas de départ en vue.' : 'Pas encore de dossard.'}
      </h1>
      <p className="max-w-md text-muted-foreground">
        {next
          ? `${next.title} ouvre ses portes. Ton billet apparaîtra ici, prêt à scanner.`
          : "Dès que tu t'inscris à une course, ton billet apparaît ici, prêt à scanner."}
      </p>
      {next ? (
        <Button asChild className="h-12 px-6 text-base font-bold">
          <Link href={`/events/${next.slug ?? next.id}`}>Voir {next.title}</Link>
        </Button>
      ) : null}
    </div>
  )
}
