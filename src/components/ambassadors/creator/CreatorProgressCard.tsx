import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Eyebrow } from '@/components/ds'
import type { CreatorProgress } from '@/lib/ambassadors/creator/presentation'
import type { CreatorNextReward } from '@/lib/ambassadors/creator/types'

interface CreatorProgressCardProps {
  totalPoints: number
  next: CreatorNextReward | null
  progress: CreatorProgress | null
  /** Thank-you line shown after the first point. */
  firstPointMessage: string | null
}

export function CreatorProgressCard({ totalPoints, next, progress, firstPointMessage }: CreatorProgressCardProps) {
  return (
    <Card variant="info" className="gap-0 py-0">
      <CardContent className="space-y-4 p-4 sm:p-6">
        <div className="flex items-end justify-between gap-3">
          <div>
            <Eyebrow>Tes points créateur</Eyebrow>
            <p className="mt-2 font-display text-display-md uppercase tabular-nums">{totalPoints}</p>
          </div>
          {next ? (
            <p className="max-w-[60%] text-right text-sm text-muted-foreground">
              Encore {next.points_remaining} point{next.points_remaining > 1 ? 's' : ''} pour : <span className="font-semibold text-foreground">{next.reward_name}</span>
            </p>
          ) : null}
        </div>
        {progress ? (
          <Progress value={progress.percent} aria-label={`Progression vers ${progress.toPoints} points`} />
        ) : (
          <p className="text-sm text-muted-foreground">Tu as atteint tous les paliers.</p>
        )}
        {firstPointMessage ? <p role="status" className="text-sm font-medium text-success">{firstPointMessage}</p> : null}
        <ul className="space-y-1 text-sm text-muted-foreground">
          <li>1 point : contenu publié et validé</li>
          <li>2 ou 3 points : contenu qui a vraiment fait venir du monde</li>
        </ul>
      </CardContent>
    </Card>
  )
}
