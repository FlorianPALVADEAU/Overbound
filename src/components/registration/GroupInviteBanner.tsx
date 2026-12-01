'use client'

import { Check, Users } from 'lucide-react'
import { useGroupInviteSummary, useJoinGroup, useMyGroup } from '@/app/api/groups/groupQueries'
import { Button } from '@/components/ui/button'
import { forgetInviteCode } from '@/lib/groups/inviteStorage'

interface GroupInviteBannerProps {
  inviteCode: string
  isSignedIn: boolean
  onRequestSignIn: () => void
  onDismiss: () => void
}

/**
 * The visitor joins a group only by tapping "Rejoindre": an invite link shared on social media must never add
 * someone to a group they did not choose. Signed-out visitors see who invites them, then sign in first.
 */
export function GroupInviteBanner({ inviteCode, isSignedIn, onRequestSignIn, onDismiss }: GroupInviteBannerProps) {
  const summary = useGroupInviteSummary(inviteCode)
  const myGroup = useMyGroup({ enabled: isSignedIn })
  const join = useJoinGroup()

  if (!summary.data) return null
  // Already in another group: nothing to offer, and the one-group rule would refuse the join anyway.
  const alreadyMember = myGroup.data?.invite_code === inviteCode
  if (myGroup.data && !alreadyMember) return null

  const { name, captain_first_name: captain } = summary.data

  if (alreadyMember) {
    return (
      <div role="status" className="flex items-center gap-3 rounded-2xl border border-success/40 bg-success/15 p-4">
        <Check className="size-5 shrink-0 text-success" aria-hidden />
        <p className="text-sm font-semibold">Tu fais partie du groupe {name}. Vous partirez ensemble.</p>
      </div>
    )
  }

  const handleJoin = () => {
    if (!isSignedIn) {
      onRequestSignIn()
      return
    }
    join.mutate(inviteCode, { onSuccess: forgetInviteCode })
  }

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-primary/40 bg-primary/10 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div className="flex items-start gap-3">
        <Users className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <div className="space-y-1">
          <p className="font-semibold">{captain ? `${captain} t’invite dans son groupe` : 'Tu es invité dans un groupe'}</p>
          <p className="text-sm text-muted-foreground">
            {name}. En le rejoignant, vous partez ensemble sur la même vague.
          </p>
          {join.error ? <p className="text-sm text-destructive">{join.error.message}</p> : null}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <Button type="button" size="cta" onClick={handleJoin} disabled={join.isPending}>
          {join.isPending ? 'Un instant…' : 'Rejoindre'}
        </Button>
        <Button type="button" variant="ghost" size="cta" onClick={onDismiss}>
          Non merci
        </Button>
      </div>
    </div>
  )
}
