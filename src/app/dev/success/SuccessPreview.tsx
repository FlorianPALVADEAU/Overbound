'use client'

import { EventSuccessView } from '@/components/events/success/EventSuccessView'

const DAY_MS = 24 * 60 * 60 * 1000

export function SuccessPreview({ count }: { count: number }) {
    const eventDate = new Date(Date.now() + 30 * DAY_MS).toISOString()
  const startTime = new Date(Date.now() + 30 * DAY_MS + 5 * 60 * 60 * 1000).toISOString()

  const registrations = Array.from({ length: count }, (_, index) => ({
    id: `preview-${index}`,
    first_name: ['Alex', 'Camille', 'Sam', 'Léa'][index % 4],
    email: `participant.avec.un.email.assez.long.${index + 1}@exemple-entreprise.fr`,
    race_format: index % 3 === 2 ? ('ranked' as const) : ('open' as const),
    start_time: startTime,
    ticket: { id: 't1', name: index % 3 === 2 ? 'RANKED - Ultra Arena' : 'OPEN - Ultra Arena' },
  }))

  return (
    <EventSuccessView
      preview
      eventSlug="ultra-arena-2026"
      hasFirstName
      registrations={registrations}
      registration={{
        id: 'preview',
        start_time: startTime,
        event: {
          id: 'e1',
          slug: 'ultra-arena-2026',
          title: 'Ultra Arena',
          subtitle: 'La course à obstacles où tu choisis ton niveau',
          date: eventDate,
          location: 'Île de loisirs de Saint-Quentin-en-Yvelines',
        },
        ticket: {
          id: 't1',
          name: 'OPEN - Ultra Arena Primal Experience Édition Limitée',
          race: { name: 'Ultra Arena', difficulty: 7, distance_km: 21 },
        },
        order: { id: 'o1', amount_total: 4500 * count, currency: 'eur' },
      }}
    />
  )
}
