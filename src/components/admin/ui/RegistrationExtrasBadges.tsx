import { Badge } from '@/components/ui/badge'

interface RegistrationExtrasBadgesProps {
  /** Number of flexible bibs; a participant row passes 0 or 1. */
  flexibleCount: number
  promoCodes: Array<{ code: string; isAmbassador: boolean }>
  upsells: Array<{ name: string; quantity: number }>
}

/** Flexible option, promo codes (ambassador ones marked) and options bought, as compact badges. */
export function RegistrationExtrasBadges({ flexibleCount, promoCodes, upsells }: RegistrationExtrasBadgesProps) {
  if (flexibleCount === 0 && promoCodes.length === 0 && upsells.length === 0) return <span className="text-muted-foreground">—</span>
  return (
    <div className="flex flex-wrap gap-1">
      {flexibleCount > 0 ? <Badge variant="outline" className="border-info/40 bg-info/15 text-info">Flexible{flexibleCount > 1 ? ` ×${flexibleCount}` : ''}</Badge> : null}
      {promoCodes.map(({ code, isAmbassador }) => (
        <Badge key={code} variant="outline" className={isAmbassador ? 'border-success/40 bg-success/15 text-success' : undefined}>
          {isAmbassador ? 'Ambassadeur ' : 'Code '}{code}
        </Badge>
      ))}
      {upsells.map(({ name, quantity }) => <Badge key={name} variant="secondary">{name}{quantity > 1 ? ` ×${quantity}` : ''}</Badge>)}
    </div>
  )
}
