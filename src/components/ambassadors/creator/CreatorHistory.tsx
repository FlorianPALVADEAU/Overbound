import { History } from 'lucide-react'
import { Disclosure } from '@/components/ds'
import { Badge } from '@/components/ui/badge'
import { formatAmbassadorDate } from '@/lib/ambassadors/dashboardPresentation'
import {
  SUBMISSION_KIND_LABELS,
  SUBMISSION_STATUS_LABELS,
  SUBMISSION_STATUS_STYLES,
  describeSubmission,
  formatCreatorPoints,
} from '@/lib/ambassadors/creator/presentation'
import type { CreatorPointsEntry, CreatorSubmission } from '@/lib/ambassadors/creator/types'
import { cn } from '@/lib/utils'

interface CreatorHistoryProps {
  submissions: CreatorSubmission[]
  pointsHistory: CreatorPointsEntry[]
}

export function CreatorHistory({ submissions, pointsHistory }: CreatorHistoryProps) {
  const pending = submissions.filter((item) => item.status === 'pending').length
  return (
    <Disclosure
      icon={<History className="size-4" />}
      title="Mes contributions"
      badge={pending > 0 ? <Badge variant="outline">{pending} en attente</Badge> : null}
      summary="Ce que tu as envoyé et les points reçus"
    >
      <div className="space-y-6">
        <section aria-label="Contributions envoyées">
          {submissions.length === 0 ? (
            <p className="text-sm text-muted-foreground">Rien d&apos;envoyé pour l&apos;instant. Ton premier contenu ou relais ira ici.</p>
          ) : (
            <ul className="divide-y divide-border">
              {submissions.map((submission) => (
                <li key={submission.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 break-all text-sm font-semibold">{describeSubmission(submission)}</p>
                    <Badge className={cn('shrink-0', SUBMISSION_STATUS_STYLES[submission.status])}>{SUBMISSION_STATUS_LABELS[submission.status]}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {SUBMISSION_KIND_LABELS[submission.kind]} · {formatAmbassadorDate(submission.created_at)}
                    {submission.status === 'approved' ? ` · ${formatCreatorPoints(submission.points_awarded)}` : ''}
                  </p>
                  {submission.decision_reason ? <p className="text-sm text-muted-foreground">{submission.decision_reason}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label="Points reçus">
          <h3 className="mb-2 text-label font-semibold uppercase text-subtle">Points reçus</h3>
          {pointsHistory.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun point créateur pour l&apos;instant.</p>
          ) : (
            <ul className="divide-y divide-border">
              {pointsHistory.map((entry) => (
                <li key={entry.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="text-sm">{entry.reason}</p>
                    <p className="text-xs text-muted-foreground">{entry.kind === 'bonus' ? 'Coup de pouce' : 'Contribution'} · {formatAmbassadorDate(entry.created_at)}</p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold tabular-nums">{formatCreatorPoints(entry.points)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Disclosure>
  )
}
