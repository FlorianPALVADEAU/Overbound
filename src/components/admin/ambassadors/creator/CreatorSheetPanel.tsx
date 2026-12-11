'use client'

import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useCreatorSheet, useFulfilCreatorReward } from '@/lib/admin/ambassadors/creatorClient'
import { mutationMessage, formatDateTime, formatPoints } from '../rewardStatus'
import { CreatorBonusDialog } from './CreatorBonusDialog'
import { SubmissionDecisionDialog } from './SubmissionDecisionDialog'
import type { CreatorSubmission } from '@/lib/ambassadors/creator/types'
import {
  CREATOR_REWARD_STATUS_LABELS,
  CREATOR_REWARD_STATUS_STYLES,
  SUBMISSION_KIND_LABELS,
  SUBMISSION_STATUS_LABELS,
  SUBMISSION_STATUS_STYLES,
} from './creatorLabels'

/** Creator tab of the ambassador sheet: points, rewards to hand over, submissions and the point history. */
export function CreatorSheetPanel({ ambassadorId, ambassadorName }: { ambassadorId: string; ambassadorName: string }) {
  const { data, isLoading, error } = useCreatorSheet(ambassadorId)
  const fulfil = useFulfilCreatorReward()
  const [bonusOpen, setBonusOpen] = useState(false)
  const [selected, setSelected] = useState<CreatorSubmission | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  if (isLoading) return <p className="text-sm text-muted-foreground">Chargement…</p>
  if (error || !data) return <p className="text-sm text-destructive" role="alert">{error?.message ?? 'Données indisponibles.'}</p>

  const markFulfilled = async (rewardId: string) => {
    setActionError(null)
    try {
      await fulfil.mutateAsync(rewardId)
    } catch (caught) {
      setActionError(mutationMessage(caught, 'Mise à jour impossible.'))
    }
  }

  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          <span className="font-semibold">{formatPoints(data.totalPoints)}</span> créateur, saison {data.season}
          {data.nextReward ? <span className="text-muted-foreground"> · prochain : {data.nextReward.reward_name} dans {formatPoints(data.nextReward.points_remaining)}</span> : null}
        </p>
        <Button type="button" size="sm" onClick={() => setBonusOpen(true)}>Coup de pouce</Button>
      </div>

      {actionError ? <p className="text-sm text-destructive" role="alert">{actionError}</p> : null}

      <section aria-label="Récompenses créateur" className="grid gap-3">
        <h3 className="text-label font-semibold uppercase text-subtle">Récompenses</h3>
        {data.rewards.length === 0 ? <p className="text-sm text-muted-foreground">Aucune récompense gagnée.</p> : (
          <ul className="grid gap-2">
            {data.rewards.map((reward) => (
              <li key={reward.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm">
                <div>
                  <p className="font-medium">{reward.reward_name}</p>
                  <p className="text-xs text-muted-foreground">{formatPoints(reward.points_required)} · gagnée le {formatDateTime(reward.earned_at)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge className={CREATOR_REWARD_STATUS_STYLES[reward.status]}>{CREATOR_REWARD_STATUS_LABELS[reward.status]}</Badge>
                  {reward.status === 'claimed' ? (
                    <Button type="button" size="sm" variant="outline" disabled={fulfil.isPending} onClick={() => void markFulfilled(reward.id)}>Marquer remise</Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Soumissions" className="grid gap-3">
        <h3 className="text-label font-semibold uppercase text-subtle">Soumissions</h3>
        {data.submissions.length === 0 ? <p className="text-sm text-muted-foreground">Aucune soumission.</p> : (
          <ul className="grid gap-2">
            {data.submissions.map((submission) => (
              <li key={submission.id} className="grid gap-1 rounded-xl border p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{SUBMISSION_KIND_LABELS[submission.kind]}</Badge>
                  <Badge className={SUBMISSION_STATUS_STYLES[submission.status]}>{SUBMISSION_STATUS_LABELS[submission.status]}</Badge>
                  {submission.status === 'approved' ? <span className="text-xs text-muted-foreground">{formatPoints(submission.points_awarded)}</span> : null}
                </div>
                <p className="break-all">{submission.url ?? submission.contact_name}</p>
                {submission.decision_reason ? <p className="text-muted-foreground">{submission.decision_reason}</p> : null}
                {submission.note ? <p className="text-muted-foreground">Note : {submission.note}</p> : null}
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">{formatDateTime(submission.created_at)}</p>
                  <Button type="button" size="sm" variant={submission.status === 'pending' ? 'default' : 'outline'} onClick={() => setSelected(submission)}>
                    {submission.status === 'pending' ? 'Traiter' : 'Modifier'}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Historique des points créateur" className="grid gap-3">
        <h3 className="text-label font-semibold uppercase text-subtle">Historique des points</h3>
        {data.pointsHistory.length === 0 ? <p className="text-sm text-muted-foreground">Aucun mouvement.</p> : (
          <ul className="grid gap-2">
            {data.pointsHistory.map((entry) => (
              <li key={entry.id} className="grid gap-1 rounded-xl border p-3 text-sm">
                <p className="font-medium">{entry.points > 0 ? '+' : ''}{entry.points} pt{Math.abs(entry.points) > 1 ? 's' : ''} · {entry.kind === 'bonus' ? 'Coup de pouce' : 'Soumission'}</p>
                <p>{entry.reason}</p>
                <p className="text-xs text-muted-foreground">{formatDateTime(entry.created_at)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {selected ? <SubmissionDecisionDialog submission={{ ...selected, ambassadorName }} onClose={() => setSelected(null)} /> : null}
      {bonusOpen ? <CreatorBonusDialog ambassadorId={ambassadorId} ambassadorName={ambassadorName} onClose={() => setBonusOpen(false)} /> : null}
    </div>
  )
}
