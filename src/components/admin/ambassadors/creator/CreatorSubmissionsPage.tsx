'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, RefreshCw } from 'lucide-react'
import { AdminPageHeader } from '@/components/admin/ui/AdminPageHeader'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useCreatorSubmissions } from '@/lib/admin/ambassadors/creatorClient'
import type { CreatorAdminSubmissionRow } from '@/lib/ambassadors/creator/apiTypes'
import type { CreatorSubmissionStatus } from '@/lib/ambassadors/creator/types'
import { formatDateTime, formatPoints } from '../rewardStatus'
import { CREATOR_STATUS_FILTERS, SUBMISSION_KIND_LABELS, SUBMISSION_STATUS_LABELS, SUBMISSION_STATUS_STYLES } from './creatorLabels'
import { SubmissionDecisionDialog } from './SubmissionDecisionDialog'
import { CreatorRewardsToHandOver } from './CreatorRewardsToHandOver'

/** Creator track admin: rewards to hand over, then the queue of content links and club relays (tap to decide). */
export function CreatorSubmissionsPage() {
  const [status, setStatus] = useState<CreatorSubmissionStatus>('pending')
  const [selected, setSelected] = useState<CreatorAdminSubmissionRow | null>(null)
  const query = useCreatorSubmissions(status)
  const rows = query.data?.submissions ?? []

  return (
    <div className="grid gap-8">
      <Link href="/dashboard/ambassadors" className="inline-flex w-fit items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft aria-hidden className="size-4" />
        Retour aux ambassadeurs
      </Link>

      <AdminPageHeader
        eyebrow="Communauté"
        title="Voie Créateur"
        description="Contenus et relais envoyés par les ambassadeurs, puis récompenses à remettre. Tu juges l'effet réel, pas le nombre de vues. Points à la main et historique : fiche de l'ambassadeur, onglet Créateur."
      />

      <CreatorRewardsToHandOver />

      <h2 className="text-label font-semibold uppercase text-subtle">Soumissions</h2>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrer par statut">
        {CREATOR_STATUS_FILTERS.map((filter) => (
          <Button key={filter.value} type="button" size="sm" variant={status === filter.value ? 'default' : 'outline'} aria-pressed={status === filter.value} onClick={() => setStatus(filter.value)}>
            {filter.label}
          </Button>
        ))}
      </div>

      {query.error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription className="flex items-center justify-between gap-3">
            <span>{query.error.message}</span>
            <Button type="button" variant="ghost" size="sm" onClick={() => void query.refetch()}>
              <RefreshCw /> Réessayer
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {query.isLoading ? <p className="text-sm text-muted-foreground">Chargement…</p> : null}
      {!query.isLoading && !query.error && rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune soumission {SUBMISSION_STATUS_LABELS[status].toLowerCase()}.</p>
      ) : null}

      <ul className="grid gap-3">
        {rows.map((row) => (
          <li key={row.id}>
            <Card variant="info" className="grid gap-2 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">{row.ambassadorName}</p>
                  <p className="truncate text-xs text-muted-foreground">{row.ambassadorEmail}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{SUBMISSION_KIND_LABELS[row.kind]}</Badge>
                  <Badge className={SUBMISSION_STATUS_STYLES[row.status]}>{SUBMISSION_STATUS_LABELS[row.status]}</Badge>
                  {row.status === 'approved' ? <Badge variant="outline">{formatPoints(row.points_awarded)}</Badge> : null}
                </div>
              </div>
              {row.url ? <p className="break-all text-sm">{row.url}</p> : null}
              {row.contact_name ? <p className="text-sm">Contact : {row.contact_name}</p> : null}
              {row.note ? <p className="text-sm text-muted-foreground">{row.note}</p> : null}
              {row.decision_reason ? <p className="text-sm">Motif : {row.decision_reason}</p> : null}
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">{formatDateTime(row.created_at)}</p>
                {row.status === 'pending' ? (
                  <Button type="button" size="sm" onClick={() => setSelected(row)}>Traiter</Button>
                ) : (
                  <div className="flex gap-2">
                    <Button asChild size="sm" variant="outline"><Link href={`/dashboard/ambassadors/${row.ambassador_id}`}>Fiche</Link></Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => setSelected(row)}>Modifier</Button>
                  </div>
                )}
              </div>
            </Card>
          </li>
        ))}
      </ul>

      {selected ? <SubmissionDecisionDialog submission={selected} onClose={() => setSelected(null)} /> : null}
    </div>
  )
}
