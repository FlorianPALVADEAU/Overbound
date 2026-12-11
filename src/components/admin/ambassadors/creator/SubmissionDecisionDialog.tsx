'use client'

import { useState } from 'react'
import { useDecideSubmission } from '@/lib/admin/ambassadors/creatorClient'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { CREATOR_MAX_POINTS_PER_SUBMISSION } from '@/lib/ambassadors/creator/program'
import type { CreatorSubmission } from '@/lib/ambassadors/creator/types'
import { formatPoints, mutationMessage } from '../rewardStatus'
import { buildDecision, SUBMISSION_KIND_LABELS, SUBMISSION_STATUS_LABELS } from './creatorLabels'

const POINT_CHOICES = Array.from({ length: CREATOR_MAX_POINTS_PER_SUBMISSION }, (_, index) => index + 1)

type DialogSubmission = CreatorSubmission & { ambassadorName: string; ambassadorEmail?: string }

/**
 * Approve (1 to 3 points) or reject a submission, or change a decision already taken. The reason is
 * mandatory, kept in the audit trail and sent to the ambassador.
 */
export function SubmissionDecisionDialog({ submission, onClose }: { submission: DialogSubmission; onClose: () => void }) {
  const decide = useDecideSubmission()
  const revise = submission.status !== 'pending'
  const [points, setPoints] = useState(submission.points_awarded > 0 ? submission.points_awarded : 1)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  const submit = async (decision: 'approve' | 'reject') => {
    setError(null)
    const draft = buildDecision({ decision, points, reason })
    if (!draft.ok) {
      setError(draft.message)
      return
    }
    try {
      await decide.mutateAsync({ submissionId: submission.id, decision: draft.value, revise })
      onClose()
    } catch (caught) {
      setError(mutationMessage(caught, 'Décision impossible.'))
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !next && !decide.isPending && onClose()}>
      <DialogContent className="sm:max-w-130">
        <DialogHeader>
          <DialogTitle>{revise ? 'Modifier la décision : ' : ''}{SUBMISSION_KIND_LABELS[submission.kind]} de {submission.ambassadorName}</DialogTitle>
          <DialogDescription>
            {revise
              ? `Décision actuelle : ${SUBMISSION_STATUS_LABELS[submission.status].toLowerCase()}, ${formatPoints(submission.points_awarded)}. Une baisse retire les points, jamais une récompense déjà gagnée.`
              : submission.ambassadorEmail}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-1 rounded-xl border p-3 text-sm">
            {submission.url ? (
              <a href={submission.url} target="_blank" rel="noopener noreferrer" className="break-all text-primary underline">{submission.url}</a>
            ) : null}
            {submission.contact_name ? <p>Contact : <span className="font-medium">{submission.contact_name}</span></p> : null}
            {submission.note ? <p className="text-muted-foreground">{submission.note}</p> : null}
          </div>
          <fieldset className="grid gap-2">
            <legend className="text-sm font-medium">Points à accorder</legend>
            <div className="flex flex-wrap gap-2">
              {POINT_CHOICES.map((choice) => (
                <Button key={choice} type="button" variant={points === choice ? 'default' : 'outline'} onClick={() => setPoints(choice)} aria-pressed={points === choice}>
                  {choice} pt{choice > 1 ? 's' : ''}
                </Button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">1 : contenu publié. 2 ou 3 : contenu qui a vraiment fait venir du monde.</p>
          </fieldset>
          <div className="grid gap-2">
            <Label htmlFor="creator-reason">Motif obligatoire, envoyé à l’ambassadeur</Label>
            <Textarea id="creator-reason" value={reason} onChange={(event) => setReason(event.target.value)} rows={3} placeholder="Ex. 300 abonnés gagnés, 12 inscriptions citées" />
          </div>
          {error ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={decide.isPending}>Annuler</Button>
          <Button type="button" variant="destructive" onClick={() => void submit('reject')} disabled={decide.isPending}>Refuser</Button>
          <Button type="button" onClick={() => void submit('approve')} disabled={decide.isPending}>
            {decide.isPending ? 'Enregistrement…' : revise ? 'Valider avec ces points' : 'Valider'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
