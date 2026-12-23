import { isPatchOfferActive, PATCH_OFFER_HEADLINE } from '@/lib/patchOffer'

/** Checkout reminder of the patch offer. Renders nothing outside the offer period. */
export function PatchOfferNote() {
  if (!isPatchOfferActive()) return null
  return (
    <div className="xmas-bar rounded-2xl p-4 pb-5">
      <p className="text-sm font-semibold">
        <span aria-hidden>🎄 </span>
        {PATCH_OFFER_HEADLINE}
      </p>
    </div>
  )
}
