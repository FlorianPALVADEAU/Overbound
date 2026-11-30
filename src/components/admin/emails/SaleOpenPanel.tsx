'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw, Send, TestTube } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { StatRow } from '@/components/ds'
import {
  fetchSaleOpenPreview,
  isSaleOpenReportComplete,
  sendSaleOpenMails,
  sendSaleOpenTestMail,
  type SaleOpenPreview,
  type SaleOpenSendReport,
} from '@/lib/email/saleOpenClient'

type Notice = { tone: 'success' | 'error'; text: string }

const formatOpening = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Europe/Paris' }).format(
        new Date(iso),
      )
    : 'date inconnue'

/** Mail "la billetterie est ouverte": test on yourself, send, resume if the run stopped early. */
export function SaleOpenPanel() {
  const [preview, setPreview] = useState<SaleOpenPreview | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [report, setReport] = useState<SaleOpenSendReport | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [testing, setTesting] = useState(false)
  const [sending, setSending] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)

  const loadPreview = useCallback(async () => {
    setLoadingPreview(true)
    const result = await fetchSaleOpenPreview()
    if (result.ok) {
      setPreview(result.data)
      setPreviewError(null)
    } else {
      setPreviewError(result.error)
    }
    setLoadingPreview(false)
  }, [])

  useEffect(() => {
    void loadPreview()
  }, [loadPreview])

  const handleTest = async () => {
    setTesting(true)
    setNotice(null)
    const result = await sendSaleOpenTestMail()
    setNotice(result.ok ? { tone: 'success', text: result.data.message } : { tone: 'error', text: result.error })
    setTesting(false)
  }

  const handleSend = async () => {
    setConfirmOpen(false)
    setSending(true)
    setNotice(null)
    const result = await sendSaleOpenMails()
    if (result.ok) {
      setReport(result.data)
      setNotice(
        isSaleOpenReportComplete(result.data)
          ? { tone: 'success', text: 'Envoi terminé.' }
          : { tone: 'error', text: 'Envoi incomplet. Relance-le pour continuer.' },
      )
    } else {
      setNotice({ tone: 'error', text: result.error })
    }
    setSending(false)
    void loadPreview()
  }

  const loaded = preview !== null
  const event = preview?.event ?? null
  const opened = event?.opened === true
  const remaining = preview?.remaining ?? 0
  const sentBefore = preview?.alreadySent ?? 0
  const busy = sending || testing
  const canSend = opened && remaining > 0 && !busy
  const placeholder = loadingPreview && !preview ? '…' : undefined

  return (
    <Card variant="info">
      <CardHeader>
        <CardTitle>Mail d'ouverture de la billetterie</CardTitle>
        <CardDescription>
          Annonce « la billetterie est ouverte » à la liste des annonces d'événements. Sert de secours si le
          cron Vercel ne part pas. Les adresses déjà servies ne reçoivent jamais le mail deux fois.
          {preview?.subject ? ` Objet : « ${preview.subject} »` : ''}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {previewError ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>{previewError}</AlertDescription>
          </Alert>
        ) : null}

        {loaded && !event ? (
          <Alert>
            <AlertDescription>Aucun événement avec une date d'ouverture de billetterie.</AlertDescription>
          </Alert>
        ) : null}

        {event ? (
          <Alert variant={opened ? 'default' : 'destructive'}>
            {opened ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
            <AlertDescription>
              {event.title} :{' '}
              {opened
                ? `billetterie ouverte depuis le ${formatOpening(event.salesStart)}.`
                : `ouverture le ${formatOpening(event.salesStart)}. L'envoi réel est bloqué jusque-là, le test reste possible.`}
            </AlertDescription>
          </Alert>
        ) : null}

        <StatRow
          compact
          stats={[
            { label: 'Destinataires', value: placeholder ?? preview?.total ?? 0, unit: 'personnes' },
            { label: 'Déjà envoyés', value: placeholder ?? sentBefore, unit: 'avant' },
            { label: 'Restants', value: placeholder ?? remaining, unit: 'à envoyer' },
            {
              label: 'Exclus',
              value: placeholder ?? preview?.skippedForOpeningMail ?? 0,
              unit: 'ont déjà l\'alerte',
            },
          ]}
        />

        {report ? (
          <StatRow
            compact
            stats={[
              { label: 'Envoyés', value: report.sent, unit: 'cette fois' },
              { label: 'Restants', value: report.remaining, unit: 'à reprendre' },
              { label: 'Échecs', value: report.failed, unit: report.suppressed ? `${report.suppressed} bloqués` : 'aucun blocage' },
            ]}
          />
        ) : null}

        {report?.aborted ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>Envoi interrompu : {report.aborted}</AlertDescription>
          </Alert>
        ) : null}

        {notice ? (
          <Alert variant={notice.tone === 'error' ? 'destructive' : 'default'}>
            {notice.tone === 'error' ? <AlertTriangle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
            <AlertDescription>{notice.text}</AlertDescription>
          </Alert>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={handleTest} disabled={busy || !event}>
            {testing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <TestTube className="mr-2 h-4 w-4" />}
            M'envoyer un test
          </Button>
          <Button onClick={() => setConfirmOpen(true)} disabled={!canSend}>
            {sending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
            {sentBefore > 0 ? `Reprendre l'envoi (${remaining})` : `Envoyer à ${remaining} personnes`}
          </Button>
          <Button variant="ghost" onClick={() => void loadPreview()} disabled={busy || loadingPreview}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loadingPreview ? 'animate-spin' : ''}`} />
            Actualiser
          </Button>
        </div>

        <p className="text-xs text-muted-foreground">
          Un gros envoi s'arrête après environ 4 minutes : si des adresses restent, relance simplement l'envoi
          jusqu'à zéro restant. Ne ferme pas la page pendant l'envoi.
        </p>
      </CardContent>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Envoyer le mail d'ouverture ?</AlertDialogTitle>
            <AlertDialogDescription>
              {`Un vrai email part à ${remaining} personnes. Cette action est irréversible. Pense à utiliser « M'envoyer un test » avant.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleSend()}>Envoyer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  )
}
