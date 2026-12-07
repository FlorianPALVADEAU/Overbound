'use client'

import type { CreatorClaimResponse, CreatorDashboardResponse } from './apiTypes'
import type { CreatorSubmissionInput } from './schemas'
import type { CreatorSubmission } from './types'

/**
 * Thin fetch wrappers for the creator track. Same role as `rewardsClient.ts`:
 * UI depends on this domain layer, never on the route-handler tree.
 */
const readError = async (response: Response, fallback: string): Promise<string> => {
  const payload = (await response.json().catch(() => ({}))) as { error?: unknown }
  return typeof payload.error === 'string' && payload.error ? payload.error : fallback
}

export const fetchCreatorDashboard = async (): Promise<CreatorDashboardResponse> => {
  const response = await fetch('/api/ambassadors/creator', { cache: 'no-store' })
  if (!response.ok) throw new Error(await readError(response, 'Impossible de charger ta voie Créateur.'))
  return (await response.json()) as CreatorDashboardResponse
}

export const submitCreatorContribution = async (input: CreatorSubmissionInput): Promise<CreatorSubmission> => {
  const response = await fetch('/api/ambassadors/creator/submissions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  if (response.status === 409) throw new Error('Tu as déjà envoyé ce lien.')
  if (!response.ok) throw new Error(await readError(response, 'Impossible d’envoyer ta contribution.'))
  const payload = (await response.json()) as { submission: CreatorSubmission }
  return payload.submission
}

export const claimCreatorReward = async (rewardLevel: number): Promise<CreatorClaimResponse> => {
  const response = await fetch('/api/ambassadors/creator/rewards/claim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reward_level: rewardLevel }),
  })
  if (!response.ok) throw new Error(await readError(response, 'Impossible de réclamer la récompense.'))
  return (await response.json()) as CreatorClaimResponse
}
