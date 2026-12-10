'use client'

import { useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { CheckCircle2, Loader2, XCircle } from 'lucide-react'
import { Container, Section } from '@/components/ds'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'

type Status = 'ready' | 'saving' | 'done' | 'error'

export default function NewsletterConfirmPage() {
  const token = useParams().token as string
  const [status, setStatus] = useState<Status>('ready')
  const [errorMessage, setErrorMessage] = useState('')

  // A button, not an automatic call: mail scanners open links, they do not click buttons.
  const confirm = async () => {
    setStatus('saving')
    setErrorMessage('')
    try {
      const response = await fetch('/api/promotions/popup-confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Ce lien est invalide ou a expiré.')
      setStatus('done')
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Une erreur est survenue')
      setStatus('error')
    }
  }

  return (
    <Section spacing="default">
      <Container size="form">
        <Card variant="info">
          <CardHeader className="text-center">
            <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-muted">
              {status === 'saving' ? (
                <Loader2 className="size-6 animate-spin text-primary" aria-hidden="true" />
              ) : status === 'done' ? (
                <CheckCircle2 className="size-6 text-success" aria-hidden="true" />
              ) : status === 'error' ? (
                <XCircle className="size-6 text-destructive" aria-hidden="true" />
              ) : null}
            </div>
            <CardTitle role="heading" aria-level={1} className="text-title">
              {status === 'done' ? 'Inscription confirmée' : 'Confirme ton inscription'}
            </CardTitle>
            <CardDescription>
              {status === 'done'
                ? 'Merci ! Ton code de bienvenue vient de partir par email. Tu peux te désinscrire à tout moment depuis nos emails.'
                : 'Un clic pour confirmer que cette adresse est bien la tienne et recevoir les nouvelles d’Overbound.'}
            </CardDescription>
          </CardHeader>

          {status === 'error' && (
            <CardContent>
              <Alert variant="destructive">
                <AlertDescription>{errorMessage}</AlertDescription>
              </Alert>
            </CardContent>
          )}

          <CardFooter className="flex flex-col gap-3">
            {(status === 'ready' || status === 'saving') && (
              <Button size="cta" className="w-full" onClick={confirm} disabled={status === 'saving'}>
                {status === 'saving' ? 'Confirmation...' : 'Je confirme mon inscription'}
              </Button>
            )}
            {(status === 'done' || status === 'error') && (
              <Button size="cta" variant="outline" className="w-full" asChild>
                <Link href="/">Retour à l’accueil</Link>
              </Button>
            )}
          </CardFooter>
        </Card>
      </Container>
    </Section>
  )
}
