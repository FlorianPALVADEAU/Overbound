'use client'

import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Eyebrow } from '@/components/ds'
import { SUBMISSION_KIND_LABELS, validateSubmissionDraft, type SubmissionFieldErrors } from '@/lib/ambassadors/creator/presentation'
import type { CreatorSubmissionInput } from '@/lib/ambassadors/creator/schemas'
import type { CreatorSubmissionKind } from '@/lib/ambassadors/creator/types'
import { cn } from '@/lib/utils'

interface CreatorSubmissionFormProps {
  submitting: boolean
  error: string | null
  success: boolean
  /** Returns true once the contribution is saved, so the form can be cleared. */
  onSubmit: (input: CreatorSubmissionInput) => Promise<boolean>
}

const KINDS: CreatorSubmissionKind[] = ['content', 'relay']

export function CreatorSubmissionForm({ submitting, error, success, onSubmit }: CreatorSubmissionFormProps) {
  const [kind, setKind] = useState<CreatorSubmissionKind>('content')
  const [url, setUrl] = useState('')
  const [contactName, setContactName] = useState('')
  const [note, setNote] = useState('')
  const [fieldErrors, setFieldErrors] = useState<SubmissionFieldErrors>({})

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const result = validateSubmissionDraft({ kind, url, contactName, note })
    if (!result.ok) {
      setFieldErrors(result.errors)
      return
    }
    setFieldErrors({})
    const saved = await onSubmit(result.data)
    if (saved) {
      setUrl('')
      setContactName('')
      setNote('')
    }
  }

  return (
    <Card variant="info" className="gap-0 py-0">
      <CardContent className="p-4 sm:p-6">
        <Eyebrow>Envoyer une contribution</Eyebrow>
        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
          <div role="group" aria-label="Type de contribution" className="grid grid-cols-2 gap-2">
            {KINDS.map((option) => (
              <Button
                key={option}
                type="button"
                variant={kind === option ? 'default' : 'outline'}
                aria-pressed={kind === option}
                className="h-11 whitespace-normal"
                onClick={() => setKind(option)}
              >
                {SUBMISSION_KIND_LABELS[option]}
              </Button>
            ))}
          </div>

          {kind === 'content' ? (
            <div className="space-y-2">
              <Label htmlFor="creator-url">Lien du contenu</Label>
              <Input
                id="creator-url"
                type="url"
                inputMode="url"
                autoComplete="off"
                placeholder="https://www.instagram.com/reel/…"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                aria-invalid={Boolean(fieldErrors.url)}
                className="h-11"
              />
              {fieldErrors.url ? <p role="alert" className="text-xs text-destructive">{fieldErrors.url}</p> : null}
              <p className="text-xs text-muted-foreground">Le contenu doit être public. Les stories ne sont pas vérifiables : parle-nous plutôt de ce qu&apos;elles ont donné dans la note.</p>
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="creator-contact">Nom du club, de la salle ou de l&apos;entreprise</Label>
              <Input
                id="creator-contact"
                autoComplete="off"
                value={contactName}
                onChange={(event) => setContactName(event.target.value)}
                aria-invalid={Boolean(fieldErrors.contact_name)}
                className="h-11"
              />
              {fieldErrors.contact_name ? <p role="alert" className="text-xs text-destructive">{fieldErrors.contact_name}</p> : null}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="creator-note">Note pour l&apos;équipe (facultatif)</Label>
            <Textarea
              id="creator-note"
              rows={3}
              maxLength={1000}
              placeholder="Ce que ça a donné : abonnés gagnés, messages reçus, inscriptions…"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>

          <Button type="submit" size="cta" className={cn('w-full sm:w-auto')} disabled={submitting}>
            {submitting ? 'Envoi en cours…' : 'Envoyer à l’équipe'}
          </Button>
          {success ? <p role="status" className="text-sm font-medium text-success">Envoyé. L&apos;équipe regarde ça et te répond ici.</p> : null}
          {error ? <p role="alert" className="text-sm font-medium text-destructive">{error}</p> : null}
        </form>
      </CardContent>
    </Card>
  )
}
