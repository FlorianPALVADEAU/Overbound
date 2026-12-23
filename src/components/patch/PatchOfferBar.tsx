'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useFeaturedEvent } from '@/app/api/events/featured/featuredEventQueries'
import { containerClass } from '@/components/ds'
import { isEventOpenForRegistration } from '@/lib/events/registrationStatus'
import { isPatchOfferActive, PATCH_OFFER_HEADLINE } from '@/lib/patchOffer'
import { cn } from '@/lib/utils'

const HIDDEN_PATHS = /^\/(dashboard|admin|account|auth)|^\/events\/[^/]+\/(register|success)/

/** Site-wide announcement of the patch offer, while it runs and registration is open. */
export function PatchOfferBar() {
  const pathname = usePathname() ?? ''
  const event = useFeaturedEvent().data?.event
  if (!event || !isPatchOfferActive() || !isEventOpenForRegistration(event) || HIDDEN_PATHS.test(pathname)) return null

  return (
    <div className="border-b border-primary/40 bg-card" role="region" aria-label="Offre patch velcro">
      <div className={cn(containerClass(), 'py-2 text-center')}>
        <p className="text-sm font-semibold">
          {PATCH_OFFER_HEADLINE}
          <Link
            href={`/events/${event.slug}/register`}
            className="ml-2 inline-flex min-h-11 items-center text-primary underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Je m’inscris
          </Link>
        </p>
      </div>
    </div>
  )
}
