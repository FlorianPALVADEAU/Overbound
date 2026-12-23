import Image from 'next/image'
import { isPatchOfferActive } from '@/lib/patchOffer'

/** The free patches of the order being built, shown as a won gift. One per bib, companion bibs excluded. */
export function PatchUnlocked({ count }: { count: number }) {
  if (count < 1 || !isPatchOfferActive()) return null
  const s = count > 1 ? 's' : ''
  return (
    <div className="xmas-bar flex items-center gap-3 rounded-2xl p-3 pb-4">
      <Image src="/images/images/patch-noel.webp" alt="" width={120} height={64} className="xmas-wiggle w-20 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">
          <span aria-hidden>🎁 </span>
          {count > 1 ? `${count} patchs velcro débloqués !` : 'Patch velcro débloqué !'}
        </p>
        <p className="text-xs">Offert{s}, à retirer avec ton dossard</p>
      </div>
      <p className="shrink-0 text-sm font-semibold">0 €</p>
    </div>
  )
}
