'use client'

import { Eyebrow, DISPLAY_TITLE } from '@/components/ds'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { useCreatorDashboard } from '@/hooks/ambassadors/useCreatorDashboard'
import type { CreatorDashboardResponse } from '@/lib/ambassadors/creator/apiTypes'
import {
  buildCreatorLadder,
  buildCreatorRecurring,
  getClaimableCreatorRewards,
  getCreatorProgress,
  getFirstPointMessage,
} from '@/lib/ambassadors/creator/presentation'
import { cn } from '@/lib/utils'
import { CreatorClaimable } from './CreatorClaimable'
import { CreatorHistory } from './CreatorHistory'
import { CreatorLadder } from './CreatorLadder'
import { CreatorProgressCard } from './CreatorProgressCard'
import { CreatorRules } from './CreatorRules'
import { CreatorSubmissionForm } from './CreatorSubmissionForm'

interface AmbassadorCreatorSectionProps {
  /** Loaded by the dashboard, which also feeds the home summary. */
  state: CreatorState
  /** An admin looking at someone else's dashboard: read only. */
  adminView?: boolean
  seasonEndsAt: string | null
}

export type CreatorState = ReturnType<typeof useCreatorDashboard>

const NEAR_POINTS = 2

export function AmbassadorCreatorSection({ state, adminView = false, seasonEndsAt }: AmbassadorCreatorSectionProps) {
  const { data, loading, loadError } = state

  return (
    <section aria-labelledby="creator-title" className="space-y-4 sm:space-y-6">
      <header className="max-w-3xl space-y-2">
        <Eyebrow>Voie Créateur</Eyebrow>
        <h2 id="creator-title" className={cn(DISPLAY_TITLE, 'text-title')}>Fais connaître Overbound, gagne des points créateur</h2>
        <p className="text-sm text-muted-foreground">
          Envoie un lien ou le nom d&apos;un contact de club. L&apos;équipe juge l&apos;effet réel, pas les vues. Ces points sont à part de tes points Ventes.
        </p>
      </header>

      {loading ? (
        <div role="status" aria-label="Chargement de la voie Créateur" className="h-40 rounded-2xl bg-muted motion-safe:animate-pulse" />
      ) : loadError || !data ? (
        <Card variant="info" className="gap-0 py-0">
          <CardContent className="space-y-3 p-4 sm:p-6">
            <p role="alert" className="text-sm font-medium text-destructive">{loadError ?? 'Impossible de charger ta voie Créateur.'}</p>
            <Button variant="outline" className="h-11" onClick={() => void state.reload()}>Réessayer</Button>
          </CardContent>
        </Card>
      ) : (
        <CreatorBody data={data} state={state} readOnly={adminView} seasonEndsAt={seasonEndsAt} />
      )}
    </section>
  )
}

interface CreatorBodyProps {
  data: CreatorDashboardResponse
  state: CreatorState
  readOnly: boolean
  seasonEndsAt: string | null
}

function CreatorBody({ data, state, readOnly, seasonEndsAt }: CreatorBodyProps) {
  const steps = buildCreatorLadder(data.rules, data.totalPoints, data.rewards)
  const recurring = buildCreatorRecurring(data.rules, data.totalPoints)
  const claimable = getClaimableCreatorRewards(data.rewards)
  const progress = getCreatorProgress(data.rules, data.totalPoints, data.nextReward)
  const firstPointMessage = getFirstPointMessage(data.totalPoints, data.nextReward)
  const rewardIsClose = data.nextReward !== null && data.nextReward.points_remaining <= NEAR_POINTS

  return (
    <div className="space-y-4 sm:space-y-6">
      <CreatorClaimable
        rewards={claimable}
        issuedCodes={state.issuedCodes}
        claimingLevel={state.claimingLevel}
        error={state.claimError}
        readOnly={readOnly}
        onClaim={(level) => void state.claim(level)}
      />

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2 lg:items-start">
        <CreatorProgressCard totalPoints={data.totalPoints} next={data.nextReward} progress={progress} firstPointMessage={firstPointMessage} />
        {readOnly ? null : (
          <CreatorSubmissionForm submitting={state.submitting} error={state.submitError} success={state.submitSuccess} onSubmit={state.submit} />
        )}
      </div>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2 lg:items-start">
        <CreatorLadder steps={steps} recurring={recurring} defaultOpen={rewardIsClose} />
        <CreatorHistory submissions={data.submissions} pointsHistory={data.pointsHistory} />
        <CreatorRules seasonEndsAt={seasonEndsAt} />
      </div>
    </div>
  )
}
