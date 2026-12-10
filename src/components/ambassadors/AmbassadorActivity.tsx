'use client'

import { useState } from 'react'
import { Users } from 'lucide-react'
import { Disclosure } from '@/components/ds'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { FORMAT_LABELS, formatAmbassadorDate, PAYMENT_STATUS_LABELS, PAYMENT_STATUS_STYLES } from '@/lib/ambassadors/dashboardPresentation'
import type { AmbassadorRecruitRow, AmbassadorTeam } from '@/types/Ambassador'
import { cn } from '@/lib/utils'

interface AmbassadorActivityProps {
  recruits: AmbassadorRecruitRow[]
  team: AmbassadorTeam | null
  onShare: () => void
}

const PREVIEW_SIZE = 5

function PointsCell({ recruit }: { recruit: AmbassadorRecruitRow }) {
  if (recruit.points_status === 'counted') return <span className="font-semibold text-success">+{recruit.points} pt{recruit.points > 1 ? 's' : ''}</span>
  if (recruit.points_status === 'revoked') return <span className="font-semibold text-destructive">Annulé</span>
  if (recruit.payment_status === 'pending') return <Badge className={PAYMENT_STATUS_STYLES.pending}>{PAYMENT_STATUS_LABELS.pending}</Badge>
  return <span className="text-muted-foreground">0 pt</span>
}

function TeamBadge({ recruit }: { recruit: AmbassadorRecruitRow }) {
  if (recruit.team_status === 'member') return <Badge className="border-success/40 bg-success/15 text-success">Dans l&apos;équipe</Badge>
  if (recruit.team_status === 'not_member') return <Badge variant="outline">Pas encore</Badge>
  return null
}

export function AmbassadorActivity({ recruits, team, onShare }: AmbassadorActivityProps) {
  const [showAll, setShowAll] = useState(false)
  const [onlyMissing, setOnlyMissing] = useState(false)
  const joined = recruits.filter((recruit) => recruit.team_status === 'member').length
  const missing = recruits.filter((recruit) => recruit.team_status === 'not_member')
  const filtered = team && onlyMissing ? missing : recruits
  const visible = showAll ? filtered : filtered.slice(0, PREVIEW_SIZE)

  return (
    <Disclosure
      icon={<Users className="size-4" />}
      title="Mes filleuls"
      badge={recruits.length > 0 ? <Badge variant="outline">{recruits.length}</Badge> : null}
      summary={recruits.length > 0 ? 'Les inscriptions faites avec ton code' : 'Personne pour le moment'}
      defaultOpen={recruits.length > 0}
    >
      {recruits.length === 0 ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">Aucune inscription avec ton code pour l&apos;instant. Envoie-le à trois amis, un seul suffit pour gagner ton premier point.</p>
          <Button variant="outline" size="cta" onClick={onShare}>
            Partager mon code
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {team ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted p-3">
              <p className="text-sm text-muted-foreground">
                <span className="font-semibold text-foreground">{team.name}</span> : {joined} filleul{joined > 1 ? 's' : ''} sur {recruits.length} dans l&apos;équipe
              </p>
              <Button variant={onlyMissing ? 'default' : 'outline'} size="cta" aria-pressed={onlyMissing} onClick={() => setOnlyMissing((value) => !value)}>
                Pas encore dans l&apos;équipe ({missing.length})
              </Button>
            </div>
          ) : null}
          {filtered.length === 0 ? <p className="text-sm text-muted-foreground">Tous tes filleuls identifiés ont rejoint l&apos;équipe.</p> : null}
          <ul className="divide-y divide-border">
            {visible.map((recruit) => (
              <li key={recruit.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className={cn('truncate font-medium', recruit.points_status === 'revoked' && 'text-muted-foreground line-through')}>{recruit.name ?? 'Participant'}</p>
                  <p className="text-xs text-muted-foreground">
                    {FORMAT_LABELS[recruit.race_format]} · {formatAmbassadorDate(recruit.signup_date)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1 text-sm">
                  <PointsCell recruit={recruit} />
                  {team ? <TeamBadge recruit={recruit} /> : null}
                </div>
              </li>
            ))}
          </ul>
          {filtered.length > PREVIEW_SIZE ? (
            <Button variant="ghost" size="cta" className="w-full" onClick={() => setShowAll((value) => !value)}>
              {showAll ? 'Voir moins' : `Voir les ${filtered.length} filleuls`}
            </Button>
          ) : null}
        </div>
      )}
    </Disclosure>
  )
}
