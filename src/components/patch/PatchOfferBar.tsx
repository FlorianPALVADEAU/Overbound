'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useFeaturedEvent } from '@/app/api/events/featured/featuredEventQueries'
import { containerClass, DISPLAY_TITLE } from '@/components/ds'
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
    <div className="xmas-bar" role="region" aria-label="Offre patch velcro">
      <Link
        href={`/events/${event.slug}/register`}
        className={cn(
          containerClass(),
          'flex items-center justify-center gap-3 py-3 pb-4 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:gap-6',
        )}
      >
        <Image src="/images/images/patch-noel.webp" alt="" width={120} height={64} className="xmas-wiggle w-20 shrink-0 rounded-xl shadow-lg sm:w-32" />
        <span className="flex min-w-0 flex-col items-start gap-1 lg:flex-row lg:items-center lg:gap-6">
          <span className="flex min-w-0 flex-col">
            <span className={cn(DISPLAY_TITLE, 'text-title')}>
              <span aria-hidden>🎄 </span>Ton patch sous le sapin<span aria-hidden> 🎁</span>
            </span>
            <span className="text-sm font-semibold text-pretty">{PATCH_OFFER_HEADLINE}</span>
          </span>
          <span className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-foreground px-4 text-sm font-semibold text-background">
            J’en profite
          </span>
        </span>
      </Link>
    </div>
  )
}
