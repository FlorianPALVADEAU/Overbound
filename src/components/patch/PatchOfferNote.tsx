import { Gift } from 'lucide-react'
import { isPatchOfferActive, PATCH_OFFER_HEADLINE } from '@/lib/patchOffer'

/** Checkout reminder of the patch offer. Renders nothing outside the offer period. */
export function PatchOfferNote() {
  if (!isPatchOfferActive()) return null
  return (
    <p className="flex items-center gap-2 text-sm font-semibold">
      <Gift aria-hidden className="size-4 shrink-0 text-primary" />
      {PATCH_OFFER_HEADLINE}
    </p>
  )
}
