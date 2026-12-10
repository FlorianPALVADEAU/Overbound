'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useCreatorRewardsToHandOver, useFulfilCreatorReward } from '@/lib/admin/ambassadors/creatorClient'
import { formatDateTime, mutationMessage } from '../rewardStatus'

/** Creator rewards claimed by ambassadors: the team hands each one over, then marks it here. */
export function CreatorRewardsToHandOver() {
  const query = useCreatorRewardsToHandOver()
  const fulfil = useFulfilCreatorReward()
  const [actionError, setActionError] = useState<string | null>(null)
  const rewards = query.data?.rewards ?? []

  const markFulfilled = async (rewardId: string) => {
    setActionError(null)
    try {
      await fulfil.mutateAsync(rewardId)
    } catch (caught) {
      setActionError(mutationMessage(caught, 'Mise à jour impossible.'))
    }
  }

  return (
    <section aria-labelledby="creator-rewards-title" className="grid gap-3">
      <h2 id="creator-rewards-title" className="text-label font-semibold uppercase text-subtle">
        Récompenses à remettre{rewards.length > 0 ? ` (${rewards.length})` : ''}
      </h2>
      {query.error ? <p className="text-sm text-destructive" role="alert">{query.error.message}</p> : null}
      {actionError ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      ) : null}
      {query.isLoading ? <p className="text-sm text-muted-foreground">Chargement…</p> : null}
      {!query.isLoading && !query.error && rewards.length === 0 ? <p className="text-sm text-muted-foreground">Aucune récompense à remettre.</p> : null}
      <ul className="grid gap-3">
        {rewards.map((reward) => (
          <li key={reward.id}>
            <Card variant="info" className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="font-semibold">{reward.reward_name}</p>
                <p className="truncate text-sm">{reward.ambassadorName}</p>
                <p className="text-xs text-muted-foreground">Réclamée le {formatDateTime(reward.claimed_at)}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button asChild size="sm" variant="outline"><Link href={`/dashboard/ambassadors/${reward.ambassador_id}`}>Fiche</Link></Button>
                <Button type="button" size="sm" disabled={fulfil.isPending} onClick={() => void markFulfilled(reward.id)}>Marquer remise</Button>
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  )
}
