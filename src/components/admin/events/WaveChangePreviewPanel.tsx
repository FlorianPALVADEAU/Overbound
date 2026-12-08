'use client'

import { useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import { AlertCircle, CheckCircle, Clock, Eye } from 'lucide-react'
import axiosClient from '@/app/api/axiosClient'
import { useAdminEventWaves } from '@/app/api/admin/events/eventsQueries'
import type { EventParticipantRow } from '@/app/api/admin/events/participantsQueries'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

export type WaveChangePreview = {
  allowed: boolean
  registration: {
    id: string
    eventId: string
    ticketId: string
    departureMode: 'wave'
    currentWaveIndex: number | null
    currentStartTime: string | null
  }
  target: {
    waveIndex: number
    startTime: string
    capacity: number
    assignedCount: number
    remainingCapacity: number
    isClosed: boolean
  }
  impacts: {
    departure: 'changed' | 'unchanged'
    group: 'none' | 'anchor_applies' | 'blocked_by_anchor'
    waveCounters: 'would_refresh'
  }
  warnings: string[]
  blockers: string[]
}

interface WaveChangePreviewPanelProps {
  eventId: string
  participant: EventParticipantRow
  onConfirmed?: () => void
}

const formatDate = (value: string | null) => value
  ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : '—'

const groupLabels: Record<WaveChangePreview['impacts']['group'], string> = {
  none: 'Aucune ancre',
  anchor_applies: 'Ancre du groupe respectée',
  blocked_by_anchor: 'Bloqué par l’ancre du groupe',
}

export function WaveChangePreviewPanel({ eventId, participant, onConfirmed }: WaveChangePreviewPanelProps) {
  const { data: waves = [], isLoading: wavesLoading } = useAdminEventWaves(eventId, participant.ticket.id)
  const [targetWaveIndex, setTargetWaveIndex] = useState('')
  const [preview, setPreview] = useState<WaveChangePreview | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const supportsWaveChanges = participant.ticket.operations.status === 'configured'
    && participant.ticket.operations.departureMode === 'wave'

  useEffect(() => {
    setTargetWaveIndex('')
    setPreview(null)
    setError(null)
    setReason('')
    setConfirmed(false)
    setSubmitError(null)
  }, [participant.id])

  const targetWave = useMemo(
    () => waves.find((wave) => String(wave.wave_index) === targetWaveIndex),
    [targetWaveIndex, waves],
  )

  const requestPreview = async () => {
    if (!targetWaveIndex || !supportsWaveChanges) return
    setLoading(true)
    setError(null)
    setPreview(null)
    setConfirmed(false)
    setSubmitError(null)
    try {
      const response = await axiosClient.post<{ preview: WaveChangePreview }>(
        `/admin/events/${eventId}/participants/${participant.id}/change-wave/preview`,
        { waveIndex: Number(targetWaveIndex) },
      )
      setPreview(response.data.preview)
    } catch (requestError) {
      const message = axios.isAxiosError(requestError)
        ? (requestError.response?.data as { error?: string } | undefined)?.error
        : null
      setError(message || 'Impossible de générer l’aperçu du changement de SAS.')
    } finally {
      setLoading(false)
    }
  }

  const confirm = async () => {
    if (!preview || !preview.allowed || !reason.trim()) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      await axiosClient.post(
        `/admin/events/${eventId}/participants/${participant.id}/change-wave/confirm`,
        {
          commandId: crypto.randomUUID(),
          waveIndex: preview.target.waveIndex,
          reason: reason.trim(),
          expectedWaveIndex: preview.registration.currentWaveIndex,
          expectedStartTime: preview.registration.currentStartTime,
        },
      )
      setConfirmed(true)
      setPreview(null)
      setReason('')
      onConfirmed?.()
    } catch (requestError) {
      const message = axios.isAxiosError(requestError)
        ? (requestError.response?.data as { error?: string } | undefined)?.error
        : null
      setSubmitError(message || 'La confirmation a échoué. Aucune modification fiable n’a été confirmée.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="space-y-3 rounded-xl border bg-muted/20 p-4" aria-labelledby="wave-preview-title">
      <div className="flex items-start gap-2">
        <Eye className="mt-0.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
        <div>
          <h3 id="wave-preview-title" className="font-medium">Prévisualiser un changement de SAS</h3>
          <p className="text-xs text-muted-foreground">Lecture seule : aucune inscription ni capacité ne sera modifiée avant votre confirmation.</p>
        </div>
      </div>
      {!supportsWaveChanges ? (
        <p className="text-sm text-muted-foreground">
          {participant.ticket.operations.status === 'unconfigured'
            ? 'Configurez les règles opérationnelles du billet pour activer la gestion du départ.'
            : 'Ce billet ne permet pas de modifier le départ par SAS.'}
        </p>
      ) : (
        <>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Select value={targetWaveIndex} onValueChange={(value) => { setTargetWaveIndex(value); setPreview(null); setError(null) }} disabled={wavesLoading || waves.length === 0}>
              <SelectTrigger aria-label="SAS cible" className="min-w-0 flex-1"><SelectValue placeholder={wavesLoading ? 'Chargement des SAS…' : waves.length ? 'Choisir une SAS cible' : 'Aucune SAS disponible'} /></SelectTrigger>
              <SelectContent>
                {waves.map((wave) => <SelectItem key={wave.wave_index} value={String(wave.wave_index)}>SAS {wave.wave_index} · {formatDate(wave.start_time)} · {wave.assigned_count}/{wave.capacity}{wave.is_closed ? ' · Fermée' : ''}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button type="button" variant="outline" onClick={requestPreview} disabled={!targetWaveIndex || loading}>
              {loading ? <Clock className="mr-2 h-4 w-4 animate-spin" /> : <Eye className="mr-2 h-4 w-4" />}
              {loading ? 'Analyse…' : 'Prévisualiser'}
            </Button>
          </div>
          {targetWave ? <p className="text-xs text-muted-foreground">SAS actuelle : {participant.departure.waveIndex ?? 'non attribuée'} · cible : SAS {targetWave.wave_index}</p> : null}
          {error ? <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert> : null}
          {confirmed ? (
            <Alert aria-label="Changement de SAS confirmé">
              <CheckCircle className="h-4 w-4 text-success" aria-hidden="true" />
              <AlertDescription>Le SAS a été changé. Les compteurs ont été recalculés et l’opération a été auditée.</AlertDescription>
            </Alert>
          ) : null}
          {preview ? (
            <div className="space-y-3 rounded-md border bg-background p-3 text-sm">
              <div className="grid gap-2 sm:grid-cols-2">
                <div><p className="text-xs text-muted-foreground">Départ actuel</p><p>{preview.registration.currentWaveIndex ? `SAS ${preview.registration.currentWaveIndex}` : 'Non attribué'} · {formatDate(preview.registration.currentStartTime)}</p></div>
                <div><p className="text-xs text-muted-foreground">Départ cible</p><p>SAS {preview.target.waveIndex} · {formatDate(preview.target.startTime)}</p></div>
              </div>
              <div className="flex flex-wrap gap-2" aria-label="Impacts du changement de SAS">
                <Badge variant={preview.impacts.departure === 'changed' ? 'secondary' : 'outline'}>Départ : {preview.impacts.departure === 'changed' ? 'Modifié' : 'Inchangé'}</Badge>
                <Badge variant="outline">Groupe : {groupLabels[preview.impacts.group]}</Badge>
                <Badge variant={preview.target.isClosed || preview.target.remainingCapacity <= 0 ? 'secondary' : 'outline'}>Capacité : {preview.target.assignedCount}/{preview.target.capacity} · {preview.target.remainingCapacity} place{preview.target.remainingCapacity > 1 ? 's' : ''}</Badge>
              </div>
              {preview.blockers.length > 0 ? <div className="space-y-1 text-sm text-destructive"><p className="font-medium">Changement bloqué</p>{preview.blockers.map((blocker) => <p key={blocker}>• {blocker}</p>)}</div> : null}
              {preview.warnings.length > 0 ? <div className="space-y-1 text-sm text-warning"><p className="font-medium">Points d’attention</p>{preview.warnings.map((warning) => <p key={warning}>• {warning}</p>)}</div> : null}
              {preview.allowed ? (
                <div className="space-y-1">
                  <label htmlFor="wave-change-reason" className="text-xs font-medium">Motif (obligatoire)</label>
                  <Textarea
                    id="wave-change-reason"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="Pourquoi cette inscription change de SAS ?"
                    maxLength={1000}
                    rows={2}
                  />
                  <p className="text-xs text-muted-foreground">Le motif est conservé dans la trace d’audit.</p>
                </div>
              ) : null}
              {submitError ? <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription>{submitError}</AlertDescription></Alert> : null}
              <Button type="button" className="w-full" disabled={!preview.allowed || !reason.trim() || submitting} onClick={confirm}>
                {submitting ? <Clock className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />}
                {submitting ? 'Confirmation…' : `Confirmer le passage en SAS ${preview.target.waveIndex}`}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </section>
  )
}
