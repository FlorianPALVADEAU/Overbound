'use client'

import { useState } from 'react'
import Link from 'next/link'
import type { AmbassadorDashboardData } from '@/types/Ambassador'
import { buildBonusSummary, buildGoal } from '@/lib/ambassadors/dashboard/goal'
import { buildLadder, getClaimableRewards } from '@/lib/ambassadors/dashboard/ladder'
import { buildReferralUrl } from '@/lib/attribution/referral'
import { useClaimAmbassadorReward } from '@/hooks/ambassadors/useClaimAmbassadorReward'
import { usePointsSinceLastVisit } from '@/hooks/ambassadors/usePointsSinceLastVisit'
import { Container, DISPLAY_TITLE, Eyebrow, Pill } from '@/components/ds'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { AmbassadorGoalCard } from '@/components/ambassadors/AmbassadorGoalCard'
import { AmbassadorShareCard } from '@/components/ambassadors/AmbassadorShareCard'
import { AmbassadorPublicCard } from '@/components/ambassadors/AmbassadorPublicCard'
import { AmbassadorClaimable } from '@/components/ambassadors/AmbassadorClaimable'
import { AmbassadorLadder } from '@/components/ambassadors/AmbassadorLadder'
import { AmbassadorLeaderboard } from '@/components/ambassadors/AmbassadorLeaderboard'
import { AmbassadorActivity } from '@/components/ambassadors/AmbassadorActivity'
import { AmbassadorPreviousEdition } from '@/components/ambassadors/AmbassadorPreviousEdition'
import { AmbassadorRules } from '@/components/ambassadors/AmbassadorRules'
import { AmbassadorTabs, type AmbassadorTabId } from '@/components/ambassadors/AmbassadorTabs'
import { AmbassadorCreatorSection } from '@/components/ambassadors/creator/AmbassadorCreatorSection'
import { CreatorSummaryCard } from '@/components/ambassadors/creator/CreatorSummaryCard'
import { useCreatorDashboard } from '@/hooks/ambassadors/useCreatorDashboard'
import type { CreatorDashboardResponse } from '@/lib/ambassadors/creator/apiTypes'
import type { ProfileName } from '@/lib/account/profile'

interface AmbassadorDashboardProps {
  profile?: ProfileName | null
  email?: string | null
  avatarUrl?: string | null
  data: AmbassadorDashboardData
  /** An admin looking at someone else's dashboard: nothing is stored in the browser. */
  adminView?: boolean
  /** Fixed creator data (design page); without it the creator section loads its own. */
  creatorData?: CreatorDashboardResponse | null
  onRewardClaimed?: () => void | Promise<void>
}

const firstNameOf = (profile?: ProfileName | null, email?: string | null) =>
  profile?.first_name?.trim() || email?.split('@')[0] || 'Ambassadeur'

export function AmbassadorDashboard({ profile, email, avatarUrl, data, adminView = false, creatorData, onRewardClaimed }: AmbassadorDashboardProps) {
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  const [tab, setTab] = useState<AmbassadorTabId>('home')
  const { claimingLevel, actionError, actionSuccess, handleClaimReward } = useClaimAmbassadorReward(onRewardClaimed)
  // Admin view without fixed data shows no creator track: nothing is fetched for someone else.
  const creatorHidden = adminView && !creatorData
  const creator = useCreatorDashboard(creatorData, !creatorHidden)
  const pointsSinceLastVisit = usePointsSinceLastVisit(data.total_points, !adminView)

  const goal = buildGoal(data.program, data.total_points)
  const steps = buildLadder(data.program, data.total_points, data.rewards)
  const bonus = buildBonusSummary(data.program, data.total_points)
  const claimable = getClaimableRewards(data.rewards)
  const rank = data.leaderboard.current_user_rank

  const handleCopy = async () => {
    if (!data.code) return
    try {
      await navigator.clipboard.writeText(data.code)
      setCopyFailed(false)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard access can be refused: the code stays on screen and the user is told how to copy it.
      setCopied(false)
      setCopyFailed(true)
    }
  }

  const handleShare = async () => {
    if (!data.code) return
    const url = buildReferralUrl(window.location.origin, data.code, data.open_event_slug)
    const text = `Je cours avec Overbound. Mon code ${data.code} te donne une réduction, il s'applique tout seul avec ce lien.`
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ text, url })
        return
      } catch {
        // Share sheet dismissed: fall back to copying the code.
      }
    }
    await handleCopy()
  }

  const changeTab = (next: AmbassadorTabId) => {
    setTab(next)
    window.scrollTo({ top: 0 })
  }

  return (
    <main className="min-h-screen bg-background pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-16">
      <Container size="page" className="pt-4 sm:pt-8">
        <header className="flex items-start justify-between gap-3 pb-2 sm:pb-6">
          <div className="min-w-0 space-y-1">
            <Eyebrow>Espace ambassadeur</Eyebrow>
            <h1 className={cn(DISPLAY_TITLE, 'text-display-md')}>Salut {firstNameOf(profile, email)}</h1>
            {rank ? <Pill variant="tag">{rank}e au classement</Pill> : null}
          </div>
          <Button asChild variant="ghost" className="h-11 shrink-0">
            <Link href="/account">Mon compte</Link>
          </Button>
        </header>
      </Container>

      <AmbassadorTabs active={tab} onChange={changeTab} attention={claimable.length > 0 ? ['home'] : []} />

      <Container size="page" className="space-y-4 py-4 sm:space-y-6 sm:py-6">
        {tab === 'home' ? (
          <>
            <AmbassadorClaimable
              rewards={claimable}
              claimingLevel={claimingLevel}
              error={actionError}
              success={actionSuccess}
              onClaim={handleClaimReward}
            />
            {/* Mobile: the code comes first, the goal second. From lg: goal left, code right. */}
            <div className="grid gap-4 sm:gap-6 lg:grid-cols-2 lg:items-start">
              <div className="order-2 lg:order-none">
                <AmbassadorGoalCard
                  goal={goal}
                  totalPoints={data.total_points}
                  openCount={data.points_breakdown.open_count}
                  rankedCount={data.points_breakdown.ranked_count}
                  pointsSinceLastVisit={pointsSinceLastVisit}
                  seasonEndsAt={data.season_ends_at}
                />
              </div>
              <div className="order-1 lg:order-none">
                <AmbassadorShareCard code={data.code} copied={copied} copyFailed={copyFailed} onCopy={handleCopy} onShare={handleShare} />
              </div>
            </div>
            {creatorHidden || !creator.data ? null : (
              <CreatorSummaryCard data={creator.data} onOpen={() => changeTab('creator')} />
            )}
          </>
        ) : null}

        {tab === 'friends' ? (
          <div className="grid gap-4 sm:gap-6 lg:grid-cols-2 lg:items-start">
            <AmbassadorActivity recruits={data.recruits_table} team={data.team} onShare={handleShare} />
            <AmbassadorLeaderboard leaderboard={data.leaderboard} defaultOpen />
          </div>
        ) : null}

        {tab === 'rewards' ? (
          <div className="grid gap-4 sm:gap-6 lg:grid-cols-2 lg:items-start">
            <AmbassadorLadder steps={steps} bonus={bonus} defaultOpen />
            {data.previous_edition ? <AmbassadorPreviousEdition edition={data.previous_edition} /> : null}
          </div>
        ) : null}

        {tab === 'creator' && !creatorHidden ? (
          <AmbassadorCreatorSection state={creator} adminView={adminView} seasonEndsAt={data.season_ends_at} />
        ) : null}

        {tab === 'profile' ? (
          <div className="grid gap-4 sm:gap-6 lg:grid-cols-2 lg:items-start">
            {adminView ? null : <AmbassadorPublicCard accountName={profile} email={email} avatarUrl={avatarUrl} />}
            <AmbassadorRules seasonEndsAt={data.season_ends_at} />
          </div>
        ) : null}
      </Container>
    </main>
  )
}
