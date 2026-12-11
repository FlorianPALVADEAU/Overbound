import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import axiosClient from '@/app/api/axiosClient'
import type { CreatorAdminRewardsResponse, CreatorAdminSubmissionsResponse, CreatorDashboardResponse } from '@/lib/ambassadors/creator/apiTypes'
import type { CreatorBonusInput, CreatorDecisionInput } from '@/lib/ambassadors/creator/schemas'
import type { CreatorSubmissionStatus } from '@/lib/ambassadors/creator/types'

/** Every admin creator query lives under one key, so a decision refreshes the queue and the sheets at once. */
const CREATOR_KEY = ['admin', 'ambassadors', 'creator'] as const

export const creatorSubmissionsKey = (status: CreatorSubmissionStatus) => [...CREATOR_KEY, 'submissions', status] as const
export const creatorRewardsToHandOverKey = [...CREATOR_KEY, 'rewards', 'claimed'] as const
export const creatorSheetKey = (ambassadorId: string) => [...CREATOR_KEY, 'sheet', ambassadorId] as const

export const useCreatorSubmissions = (status: CreatorSubmissionStatus) =>
  useQuery<CreatorAdminSubmissionsResponse, Error>({
    queryKey: creatorSubmissionsKey(status),
    queryFn: async () => {
      const response = await axiosClient.get<CreatorAdminSubmissionsResponse>('/admin/ambassadors/creator/submissions', {
        params: { status },
      })
      return response.data
    },
  })

/** Claimed creator rewards of every ambassador, waiting for the team to hand them over. */
export const useCreatorRewardsToHandOver = () =>
  useQuery<CreatorAdminRewardsResponse, Error>({
    queryKey: creatorRewardsToHandOverKey,
    queryFn: async () => {
      const response = await axiosClient.get<CreatorAdminRewardsResponse>('/admin/ambassadors/creator/rewards')
      return response.data
    },
  })

/** One ambassador's creator view (points, rewards, submissions, history), same shape as the ambassador's own. */
export const useCreatorSheet = (ambassadorId: string) =>
  useQuery<CreatorDashboardResponse, Error>({
    queryKey: creatorSheetKey(ambassadorId),
    queryFn: async () => {
      const response = await axiosClient.get<CreatorDashboardResponse>(`/admin/ambassadors/${ambassadorId}/creator`)
      return response.data
    },
  })

const useInvalidateCreator = () => {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: ['admin', 'ambassadors'] })
}

export const useDecideSubmission = () => {
  const invalidate = useInvalidateCreator()
  return useMutation({
    mutationFn: async (payload: { submissionId: string; decision: CreatorDecisionInput; revise?: boolean }) => {
      const body = payload.revise ? { ...payload.decision, revise: true } : payload.decision
      await axiosClient.patch(`/admin/ambassadors/creator/submissions/${payload.submissionId}`, body)
    },
    onSuccess: invalidate,
  })
}

export const useGrantCreatorBonus = () => {
  const invalidate = useInvalidateCreator()
  return useMutation({
    mutationFn: async (payload: { ambassadorId: string; bonus: CreatorBonusInput }) => {
      await axiosClient.post(`/admin/ambassadors/${payload.ambassadorId}/creator/bonus`, payload.bonus)
    },
    onSuccess: invalidate,
  })
}

export const useFulfilCreatorReward = () => {
  const invalidate = useInvalidateCreator()
  return useMutation({
    mutationFn: async (rewardId: string) => {
      await axiosClient.patch(`/admin/ambassadors/creator/rewards/${rewardId}`, { status: 'fulfilled' })
    },
    onSuccess: invalidate,
  })
}
