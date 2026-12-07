import { Info } from 'lucide-react'
import { Disclosure } from '@/components/ds'
import { formatAmbassadorLongDate } from '@/lib/ambassadors/dashboardPresentation'

interface CreatorRulesProps {
  seasonEndsAt: string | null
}

export function CreatorRules({ seasonEndsAt }: CreatorRulesProps) {
  const endDate = formatAmbassadorLongDate(seasonEndsAt)
  return (
    <Disclosure icon={<Info className="size-4" />} title="Règles de la voie Créateur" summary="Validation, points, expiration">
      <ul className="space-y-2 text-sm text-muted-foreground">
        <li>L&apos;équipe valide les points et peut refuser un contenu non public, copié ou hors sujet.</li>
        <li>Les points créateur sont à part de tes points Ventes : ils ne modifient ni tes paliers ni ton classement.</li>
        <li>Les points créateur ne sont pas échangeables contre de l&apos;argent.</li>
        <li>{endDate ? `Les récompenses doivent être réclamées avant la fin de la saison, le ${endDate}.` : 'Les récompenses doivent être réclamées avant la fin de la saison.'}</li>
      </ul>
    </Disclosure>
  )
}
