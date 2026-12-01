'use client'

import Link from 'next/link'
import { useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { MapPinIcon } from 'lucide-react'
import { useSession } from '@/app/api/session/sessionQueries'
import { useCompletionDetails } from '@/app/api/account/registrations/completionQueries'
import { AccountScreen, Eyebrow } from '@/components/account/AccountScreen'
import { CompleteRegistrationForm } from '@/components/account/CompleteRegistrationForm'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatLongDate } from '@/lib/account/format'

function Message({ title, message, children }: { title: string; message?: string; children?: React.ReactNode }) {
  return (
    <AccountScreen narrow>
      <div className="space-y-4 py-10">
        <h1 className="text-balance text-title font-display font-bold uppercase leading-tight">{title}</h1>
        {message ? <p className="text-muted-foreground">{message}</p> : null}
        {children}
      </div>
    </AccountScreen>
  )
}

export default function CompleteRegistrationPage() {
  const params = useParams<{ id: string }>()
  const registrationId = params?.id ?? ''
  const router = useRouter()
  const { data: session, isLoading: sessionLoading } = useSession()
  const { data, isLoading, error } = useCompletionDetails(registrationId)

  useEffect(() => {
    if (!sessionLoading && !session?.user) {
      router.replace(`/auth/login?next=${encodeURIComponent(`/account/registration/${registrationId}/complete`)}`)
    }
  }, [session?.user, sessionLoading, router, registrationId])

  if (isLoading || sessionLoading) {
    return (
      <AccountScreen narrow>
        <div className="space-y-4" aria-busy="true" aria-label="Chargement de ton inscription">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-12 w-3/4" />
          <Skeleton className="h-14 w-full" />
        </div>
      </AccountScreen>
    )
  }

  if (error || !data) {
    return (
      <Message title="Inscription introuvable" message={error?.message}>
        <Button asChild variant="outline" size="cta">
          <Link href="/account">Mes billets</Link>
        </Button>
      </Message>
    )
  }

  const { registration } = data
  return (
    <AccountScreen narrow>
      <header>
        <Eyebrow className="text-primary">Dernière étape</Eyebrow>
        <h1 className="mt-2 text-balance text-display-md font-display font-bold uppercase leading-none">
          {registration.event.title ?? 'Ton inscription'}
        </h1>
        <div className="mt-3 space-y-1 text-sm text-muted-foreground">
          {registration.ticketName ? <p className="font-semibold text-foreground">{registration.ticketName}</p> : null}
          {registration.event.date ? <p className="first-letter:uppercase">{formatLongDate(registration.event.date)}</p> : null}
          {registration.event.location ? (
            <p className="flex items-center gap-2">
              <MapPinIcon className="size-4" />
              {registration.event.location}
            </p>
          ) : null}
        </div>
      </header>

      <div className="mt-8 space-y-8">
        <p className="text-sm leading-relaxed text-muted-foreground">
          Ton paiement est bien reçu et ta place est réservée. Un incident technique à l&apos;ouverture de la billetterie a effacé les
          informations que tu avais saisies : il nous manque ta décharge signée et ton contact d&apos;urgence. Ça prend deux minutes.
        </p>
        <CompleteRegistrationForm
          registrationId={registration.id}
          defaults={data.defaults}
          askTshirtSize={data.askTshirtSize}
          tshirtSizes={data.tshirtSizes}
        />
      </div>
    </AccountScreen>
  )
}
