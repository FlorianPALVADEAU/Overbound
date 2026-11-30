import Image from 'next/image'
import { CardCarousel } from '@/components/shared/CardCarousel'
import { Container, DISPLAY_TITLE, Pill, SectionHeader } from '@/components/ds'
import { COVER } from '@/constants/coverImages'
import { cn } from '@/lib/utils'

interface Perk {
  title: string
  text: string
  tag: 'Inclus' | 'En option'
  image: string
  /** CSS object-position, to keep the subject in frame whatever the card ratio. */
  position?: string
}

const IMG = COVER.event.perks

const PERKS: Perk[] = [
  { title: 'Dossard officiel', text: 'Avec QR code pour le retrait et le chrono.', tag: 'Inclus', image: IMG.bib, position: '50% 40%' },
  { title: 'Médaille finisher', text: 'Remise à ton arrivée, quel que soit ton nombre de tours.', tag: 'Inclus', image: IMG.medal, position: '50% 35%' },
  { title: 'Chronométrage', text: 'Tes tours et ton résultat sur le parcours.', tag: 'Inclus', image: IMG.timing, position: '50% 40%' },
  { title: 'Accès au village', text: 'Zones de repos, ambiance et restauration.', tag: 'Inclus', image: IMG.village, position: '50% 55%' },
  { title: 'T-shirt finisher', text: "Le t-shirt de l'événement, à ajouter à l'étape Options.", tag: 'En option', image: IMG.tshirt },
  { title: 'Patch velcro', text: 'Le patch Overbound Finisher à fixer sur ton sac ou ta veste.', tag: 'En option', image: IMG.patch },
  { title: 'Pack photo', text: 'Tes photos de course en haute définition, après l’événement.', tag: 'En option', image: IMG.photoPack, position: '80% 40%' },
]

/** What the entry includes and the options offered at registration, as a slider. */
export function EventPerks() {
  return (
    <Container>
      <SectionHeader eyebrow="Ce que tu gagnes" title="Tu repars avec bien plus qu&apos;un dossard." flush />

      <div className="mt-10 sm:mt-12">
        <CardCarousel
          items={PERKS}
          getKey={(perk) => perk.title}
          roomy
          autoplayMs={4500}
          contentClassName="-ml-3 pb-24"
          itemClassName="pl-3 basis-[82%] sm:basis-[48%] lg:basis-[32%]"
          renderItem={({ title, text, tag, image, position }, index) => (
            <div
              className={cn(
                'relative isolate flex h-full min-h-72 flex-col justify-between overflow-hidden rounded-2xl border p-6',
                tag === 'Inclus' ? 'border-primary/50' : 'border-dashed border-foreground/25',
              )}
            >
              <Image
                src={image}
                alt=""
                fill
                sizes="(min-width: 1024px) 32vw, (min-width: 640px) 48vw, 82vw"
                className="-z-20 object-cover"
                style={{ objectPosition: position }}
              />
              <div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-t from-surface-deep via-surface-deep/55 to-surface-deep/55" />
              <div className="flex items-start justify-between">
                <span
                  aria-hidden
                  className="font-display text-5xl font-bold leading-none text-primary drop-shadow-lg"
                >
                  {String(index + 1).padStart(2, '0')}
                </span>
                <Pill variant={tag === 'Inclus' ? 'tag' : 'tag-muted'}>{tag}</Pill>
              </div>
              <div className="mt-8 min-w-0">
                <p className={cn(DISPLAY_TITLE, 'text-title')}>{title}</p>
                <p className="mt-2 text-sm text-muted-foreground">{text}</p>
              </div>
            </div>
          )}
        />
      </div>
    </Container>
  )
}
