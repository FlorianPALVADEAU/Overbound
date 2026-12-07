import { Check, Lock } from 'lucide-react'
import { Disclosure } from '@/components/ds'
import { Badge } from '@/components/ui/badge'
import { CREATOR_REWARD_STATUS_LABELS, type CreatorLadderStep, type CreatorRecurringSummary } from '@/lib/ambassadors/creator/presentation'
import { REWARD_STATUS_STYLES } from '@/lib/ambassadors/dashboardPresentation'
import { cn } from '@/lib/utils'

interface CreatorLadderProps {
  steps: CreatorLadderStep[]
  recurring: CreatorRecurringSummary | null
  defaultOpen?: boolean
}

const STATE_LABELS = { reached: 'Atteint', next: 'Prochain palier', locked: 'Verrouillé' } as const

export function CreatorLadder({ steps, recurring, defaultOpen = false }: CreatorLadderProps) {
  const reached = steps.filter((step) => step.state === 'reached').length
  return (
    <Disclosure
      title="Les récompenses créateur"
      badge={<Badge variant="outline">{reached} / {steps.length}</Badge>}
      summary="Tous les paliers et ce que tu gagnes"
      defaultOpen={defaultOpen}
    >
      <ol className="space-y-1">
        {steps.map((step) => (
          <li
            key={step.level}
            className={cn(
              'flex items-start gap-3 rounded-xl px-3 py-3',
              step.state === 'next' && 'border border-primary/40 bg-primary/10',
              step.state === 'locked' && 'text-muted-foreground',
            )}
          >
            <span className="sr-only">{STATE_LABELS[step.state]} : </span>
            <span aria-hidden className="mt-0.5 shrink-0">
              {step.state === 'reached' ? <Check className="size-5 text-success" /> : <Lock className="size-5" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className={cn('font-semibold', step.state === 'reached' && 'text-foreground')}>{step.name}</p>
              {step.state === 'next' ? <p className="mt-0.5 text-sm text-muted-foreground">{step.description}</p> : null}
              {step.rewardExpired ? (
                <Badge className="mt-1" variant="outline">Expirée</Badge>
              ) : step.rewardStatus && step.rewardStatus !== 'earned' ? (
                <Badge className={cn('mt-1', REWARD_STATUS_STYLES[step.rewardStatus])}>{CREATOR_REWARD_STATUS_LABELS[step.rewardStatus]}</Badge>
              ) : null}
            </div>
            <p className="shrink-0 text-sm font-semibold tabular-nums">{step.pointsRequired} pts</p>
          </li>
        ))}
      </ol>
      {recurring ? (
        <div className="mt-4 rounded-xl border border-border bg-muted/40 px-3 py-3 text-sm">
          <p className="font-semibold">Ensuite, tous les {recurring.intervalPoints} points</p>
          <p className="mt-1 text-muted-foreground">{recurring.name}.</p>
          <p className="mt-1 text-muted-foreground">
            {recurring.earned > 0
              ? `${recurring.earned} gagné${recurring.earned > 1 ? 's' : ''}. Prochain à ${recurring.nextAt} pts.`
              : `Le premier à ${recurring.nextAt} pts.`}
          </p>
        </div>
      ) : null}
    </Disclosure>
  )
}
