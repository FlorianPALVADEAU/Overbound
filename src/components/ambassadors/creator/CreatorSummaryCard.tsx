import { ChevronRight, Video } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Eyebrow } from '@/components/ds'
import type { CreatorDashboardResponse } from '@/lib/ambassadors/creator/apiTypes'
import { getCreatorProgress } from '@/lib/ambassadors/creator/presentation'

interface CreatorSummaryCardProps {
  data: CreatorDashboardResponse
  onOpen: () => void
}

/** Creator points at a glance on the home tab. The whole card opens the Créateur tab. */
export function CreatorSummaryCard({ data, onOpen }: CreatorSummaryCardProps) {
  const { totalPoints, nextReward: next } = data
  const progress = getCreatorProgress(data.rules, totalPoints, next)

  return (
    <button type="button" onClick={onOpen} className="block w-full text-left" aria-label="Voir ma voie Créateur">
      <Card variant="info" className="gap-0 py-0">
        <CardContent className="space-y-3 p-4 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Video aria-hidden className="size-5 text-primary" />
              <div>
                <Eyebrow>Points créateur</Eyebrow>
                <p className="mt-1 font-display text-title uppercase tabular-nums">{totalPoints}</p>
              </div>
            </div>
            <ChevronRight aria-hidden className="size-5 shrink-0 text-muted-foreground" />
          </div>
          {progress ? <Progress value={progress.percent} aria-label={`Progression vers ${progress.toPoints} points`} /> : null}
          <p className="text-sm text-muted-foreground">
            {next ? (
              <>
                Encore {next.points_remaining} point{next.points_remaining > 1 ? 's' : ''} pour : <span className="font-semibold text-foreground">{next.reward_name}</span>
              </>
            ) : (
              'Tu as atteint tous les paliers.'
            )}
          </p>
        </CardContent>
      </Card>
    </button>
  )
}
