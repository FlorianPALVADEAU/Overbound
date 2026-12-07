'use client'

import { useState } from 'react'
import { useGrantCreatorBonus } from '@/lib/admin/ambassadors/creatorClient'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { mutationMessage } from '../rewardStatus'
import { buildBonus } from './creatorLabels'

/** "Coup de pouce": grants creator points by hand, with a reason. Never touches the sales points. */
export function CreatorBonusDialog({ ambassadorId, ambassadorName, onClose }: { ambassadorId: string; ambassadorName: string; onClose: () => void }) {
  const grant = useGrantCreatorBonus()
  const [points, setPoints] = useState('1')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    setError(null)
    const draft = buildBonus({ points: Math.trunc(Number(points) || 0), reason })
    if (!draft.ok) {
      setError(draft.message)
      return
    }
    try {
      await grant.mutateAsync({ ambassadorId, bonus: draft.value })
      onClose()
    } catch (caught) {
      setError(mutationMessage(caught, 'Bonus impossible.'))
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !next && !grant.isPending && onClose()}>
      <DialogContent className="sm:max-w-130">
        <DialogHeader>
          <DialogTitle>Coup de pouce créateur</DialogTitle>
          <DialogDescription>{ambassadorName}. Points créateur uniquement, les points Ventes ne bougent pas. Un nombre négatif retire des points.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="bonus-points">Points créateur</Label>
            <Input id="bonus-points" type="number" step={1} value={points} onChange={(event) => setPoints(event.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="bonus-reason">Motif obligatoire</Label>
            <Input id="bonus-reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Ex. vidéo à 300 abonnés gagnés" />
          </div>
          {error ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={grant.isPending}>Annuler</Button>
          <Button type="button" onClick={() => void save()} disabled={grant.isPending || reason.trim().length < 3}>
            {grant.isPending ? 'Enregistrement…' : 'Accorder'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
