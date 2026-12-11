import type {
  CreatorLevel,
  CreatorNextReward,
  CreatorPointsEntry,
  CreatorProgramRules,
  CreatorReward,
  CreatorSubmission,
} from './types'

/**
 * Contrat partagé route et navigateur de la voie Créateur.
 * Routes ambassadeur :
 *   GET  /api/ambassadors/creator                  -> CreatorDashboardResponse
 *   POST /api/ambassadors/creator/submissions      -> { submission } (409 doublon)
 *   POST /api/ambassadors/creator/rewards/claim    -> CreatorClaimResponse
 * Routes admin (requireAdmin) :
 *   GET   /api/admin/ambassadors/[id]/creator              -> CreatorDashboardResponse
 *   GET   /api/admin/ambassadors/creator/submissions?status=pending|approved|rejected
 *   GET   /api/admin/ambassadors/creator/rewards              -> CreatorAdminRewardsResponse (réclamées, à remettre)
 *   PATCH /api/admin/ambassadors/creator/submissions/[id]  (creatorDecisionSchema)
 *   POST  /api/admin/ambassadors/[id]/creator/bonus        (creatorBonusSchema)
 *   PATCH /api/admin/ambassadors/creator/rewards/[id]      { status: 'fulfilled' }
 */
export interface CreatorDashboardResponse {
  season: number
  totalPoints: number
  rules: CreatorProgramRules
  levels: CreatorLevel[]
  nextReward: CreatorNextReward | null
  rewards: CreatorReward[]
  submissions: CreatorSubmission[]
  pointsHistory: CreatorPointsEntry[]
}

export interface CreatorClaimResponse {
  reward: CreatorReward
  /** Code promo généré pour une récompense de type remise, absent sinon. */
  promoCode: { code: string; expiresAt: string | null } | null
}

export interface CreatorAdminSubmissionRow extends CreatorSubmission {
  ambassadorName: string
  ambassadorEmail: string
}

export interface CreatorAdminSubmissionsResponse {
  submissions: CreatorAdminSubmissionRow[]
}

export interface CreatorAdminRewardRow extends CreatorReward {
  ambassadorName: string
  ambassadorEmail: string
}

export interface CreatorAdminRewardsResponse {
  rewards: CreatorAdminRewardRow[]
}
