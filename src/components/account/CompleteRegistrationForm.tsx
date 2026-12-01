'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { Shirt } from 'lucide-react'
import { ACCOUNT_REGISTRATIONS_QUERY_KEY } from '@/app/api/account/registrations/accountRegistrationsQueries'
import ConfirmationStep from '@/components/registration/ConfirmationStep'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { REGULATION_VERSION } from '@/constants/registration'
import { HEALTH_DATA_CONSENT_LABEL, needsHealthDataConsent } from '@/lib/legal/healthData'
import { isCompletionAdult } from '@/lib/registrations/completion'

interface CompleteRegistrationFormProps {
  registrationId: string
  defaults: { firstName: string; lastName: string; birthDate: string }
  askTshirtSize: boolean
  tshirtSizes: readonly string[]
}

/**
 * Finishes a registration that exists without its waiver: the holder states who runs, gives an
 * emergency contact and signs. Same fields and same stored waiver as the checkout.
 */
export function CompleteRegistrationForm({ registrationId, defaults, askTshirtSize, tshirtSizes }: CompleteRegistrationFormProps) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const [isPending, startTransition] = useTransition()
  const [firstName, setFirstName] = useState(defaults.firstName)
  const [lastName, setLastName] = useState(defaults.lastName)
  const [birthDate, setBirthDate] = useState(defaults.birthDate)
  const [emergencyContactName, setEmergencyContactName] = useState('')
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('')
  const [medicalInfo, setMedicalInfo] = useState('')
  const [healthDataConsent, setHealthDataConsent] = useState(false)
  const [tshirtSize, setTshirtSize] = useState('')
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(false)
  const [rulebookAccepted, setRulebookAccepted] = useState(false)
  const [signatureImage, setSignatureImage] = useState<string | null>(null)
  const [showErrors, setShowErrors] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const missing = (value: string) => showErrors && !value.trim()
  const isMinor = Boolean(birthDate) && !isCompletionAdult(birthDate, new Date())
  const complete =
    firstName.trim() &&
    lastName.trim() &&
    birthDate &&
    emergencyContactName.trim() &&
    emergencyContactPhone.trim() &&
    (!askTshirtSize || tshirtSize) &&
    (!needsHealthDataConsent(medicalInfo) || healthDataConsent) &&
    disclaimerAccepted &&
    rulebookAccepted &&
    signatureImage

  const submit = () => {
    setError(null)
    if (!complete || isMinor) {
      setShowErrors(true)
      return
    }
    startTransition(async () => {
      try {
        const response = await fetch(`/api/account/registrations/${registrationId}/complete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            participant: { firstName, lastName, birthDate, emergencyContactName, emergencyContactPhone, medicalInfo, healthDataConsent },
            ...(askTshirtSize ? { tshirtSize } : {}),
            signatureImage,
            signatureMetadata: { regulationVersion: REGULATION_VERSION, signedAt: new Date().toISOString() },
            disclaimer: { read: disclaimerAccepted, accepted: disclaimerAccepted, rulebookAccepted },
          }),
        })
        if (!response.ok) {
          const payload = await response.json().catch(() => ({}))
          throw new Error(payload.error || 'Impossible de finaliser ton inscription.')
        }
        setSuccess(true)
        await queryClient.invalidateQueries({ queryKey: ACCOUNT_REGISTRATIONS_QUERY_KEY })
        setTimeout(() => {
          router.push('/account')
          router.refresh()
        }, 1500)
      } catch (submitError) {
        setError(submitError instanceof Error ? submitError.message : "Une erreur inattendue s'est produite.")
      }
    })
  }

  const fieldClass = (invalid: boolean) => (invalid ? 'border-destructive' : '')

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <h2 className="text-title font-display font-bold uppercase">Qui court ?</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="complete-first-name">Prénom *</Label>
            <Input id="complete-first-name" autoComplete="given-name" value={firstName} onChange={(e) => setFirstName(e.target.value)} className={fieldClass(missing(firstName))} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="complete-last-name">Nom *</Label>
            <Input id="complete-last-name" autoComplete="family-name" value={lastName} onChange={(e) => setLastName(e.target.value)} className={fieldClass(missing(lastName))} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="complete-birth-date">Date de naissance *</Label>
            <Input id="complete-birth-date" type="date" autoComplete="bday" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className={fieldClass(missing(birthDate) || isMinor)} />
            {isMinor ? <p className="text-xs text-destructive">Participation réservée aux personnes majeures.</p> : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="complete-emergency-name">Contact d&apos;urgence *</Label>
            <Input id="complete-emergency-name" value={emergencyContactName} onChange={(e) => setEmergencyContactName(e.target.value)} className={fieldClass(missing(emergencyContactName))} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="complete-emergency-phone">Téléphone du contact *</Label>
            <Input id="complete-emergency-phone" type="tel" autoComplete="tel" value={emergencyContactPhone} onChange={(e) => setEmergencyContactPhone(e.target.value)} className={fieldClass(missing(emergencyContactPhone))} />
          </div>
        </div>

        {askTshirtSize ? (
          <div className="space-y-2">
            <Label htmlFor="complete-tshirt">
              <Shirt aria-hidden className="size-4 text-primary" />
              Taille du T-shirt offert *
            </Label>
            <Select value={tshirtSize} onValueChange={setTshirtSize}>
              <SelectTrigger id="complete-tshirt" size="lg" className={`w-full sm:max-w-sm ${fieldClass(showErrors && !tshirtSize)}`}>
                <SelectValue placeholder="Choisis ta taille" />
              </SelectTrigger>
              <SelectContent>
                {tshirtSizes.map((size) => (
                  <SelectItem key={size} value={size}>
                    {size}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}

        <div className="space-y-2">
          <Label htmlFor="complete-medical">Informations médicales utiles (facultatif)</Label>
          <Textarea id="complete-medical" rows={2} value={medicalInfo} onChange={(e) => setMedicalInfo(e.target.value)} />
          {needsHealthDataConsent(medicalInfo) ? (
            <div className="flex items-start gap-3 pt-1">
              <Checkbox
                id="complete-health-consent"
                checked={healthDataConsent}
                onCheckedChange={(checked) => setHealthDataConsent(checked === true)}
                className={showErrors && !healthDataConsent ? 'border-destructive' : ''}
              />
              <Label htmlFor="complete-health-consent" className="text-xs font-normal leading-relaxed text-muted-foreground">
                {HEALTH_DATA_CONSENT_LABEL} Sans cet accord, ces informations ne sont pas enregistrées.
              </Label>
            </div>
          ) : null}
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Préviens ton contact d&apos;urgence que tu donnes ses coordonnées à Overbound. Le jour J, une pièce d&apos;identité à ton nom et ton
          Pass Prévention Santé (PPS) FFA, ou ta licence FFA en cours de validité, te seront demandés au retrait du dossard. Tes données servent à gérer
          ta participation et ta sécurité (
          <a href="/privacy-policies" target="_blank" rel="noreferrer" className="underline underline-offset-2">
            politique de confidentialité
          </a>
          ).
        </p>
      </section>

      <ConfirmationStep
        disclaimerAccepted={disclaimerAccepted}
        rulebookAccepted={rulebookAccepted}
        signatureImage={signatureImage}
        showErrors={showErrors}
        onDisclaimerAcceptedChange={setDisclaimerAccepted}
        onRulebookAcceptedChange={setRulebookAccepted}
        onSignatureChange={setSignatureImage}
      />

      <div className="space-y-3">
        <Button onClick={submit} disabled={isPending || success} size="cta" className="w-full">
          {isPending ? 'Enregistrement…' : success ? 'Inscription finalisée !' : 'Signer et finaliser mon inscription'}
        </Button>
        {showErrors && !complete ? (
          <p role="alert" className="text-sm text-destructive">
            Complète tous les champs, coche les cases et signe.
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        {success ? <p className="text-sm text-success">C&apos;est enregistré. On t&apos;emmène vers ton dossard…</p> : null}
      </div>
    </div>
  )
}
