import { Gift } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Eyebrow } from '@/components/ds'
import { formatAmbassadorLongDate } from '@/lib/ambassadors/dashboardPresentation'
import type { CreatorReward } from '@/lib/ambassadors/creator/types'

interface IssuedCode {
  code: string
  expiresAt: string | null
}

interface CreatorClaimableProps {
  rewards: CreatorReward[]
  issuedCodes: Record<number, IssuedCode>
  claimingLevel: number | null
  error: string | null
  readOnly?: boolean
  onClaim: (rewardLevel: number) => void
}

const formatExpiry = (value: string | null): string | null => {
  if (!value) return null
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Paris' }).format(new Date(value))
}

/** Creator rewards to claim, and the promo code issued right after a claim. */
export function CreatorClaimable({ rewards, issuedCodes, claimingLevel, error, readOnly = false, onClaim }: CreatorClaimableProps) {
  const issued = Object.entries(issuedCodes)
  if (rewards.length === 0 && issued.length === 0 && !error) return null

  return (
    <Card variant="photo" className="gap-0 py-0">
      <CardContent className="space-y-4 p-4 sm:p-6">
        {rewards.length > 0 ? (
          <>
            <Eyebrow>Récompense créateur à réclamer</Eyebrow>
            <ul className="space-y-3">
              {rewards.map((reward) => (
                <li key={reward.id} className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/15">
                      <Gift className="size-6 text-primary" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{reward.reward_name}</p>
                      {reward.expires_at ? (
                        <p className="text-xs text-muted-foreground">À réclamer avant le {formatAmbassadorLongDate(reward.expires_at)}</p>
                      ) : null}
                    </div>
                  </div>
                  {readOnly ? null : (
                    <Button size="cta" className="w-full shrink-0 px-6 sm:w-auto" disabled={claimingLevel !== null} onClick={() => onClaim(reward.reward_level)}>
                      {claimingLevel === reward.reward_level ? 'Envoi en cours…' : 'Réclamer'}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">Un code de remise est valable dès que tu réclames, pendant la durée indiquée : réclame-le au moment de t’en servir.</p>
          </>
        ) : null}
        {issued.map(([level, issuedCode]) => (
          <div key={level} role="status" className="rounded-xl border border-success/40 bg-success/10 px-3 py-3 text-sm">
            <p className="font-semibold text-success">Ton code : <span className="font-mono tracking-tight">{issuedCode.code}</span></p>
            {issuedCode.expiresAt ? <p className="mt-1 text-muted-foreground">Valable jusqu&apos;au {formatExpiry(issuedCode.expiresAt)}</p> : null}
          </div>
        ))}
        {error ? <p role="alert" className="text-sm font-medium text-destructive">{error}</p> : null}
      </CardContent>
    </Card>
  )
}
