import { useCallback, useEffect, useState } from 'react'
import type { CreatorDashboardResponse } from '@/lib/ambassadors/creator/apiTypes'
import { claimCreatorReward, fetchCreatorDashboard, submitCreatorContribution } from '@/lib/ambassadors/creator/client'
import type { CreatorSubmissionInput } from '@/lib/ambassadors/creator/schemas'

interface IssuedCode {
  code: string
  expiresAt: string | null
}

/**
 * Loads the creator track and exposes its two actions. With `initialData` (design
 * page, admin view) or with `enabled = false` nothing is fetched.
 */
export function useCreatorDashboard(initialData?: CreatorDashboardResponse | null, enabled = true) {
  const [data, setData] = useState<CreatorDashboardResponse | null>(initialData ?? null)
  const [loading, setLoading] = useState(enabled && !initialData)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitSuccess, setSubmitSuccess] = useState(false)
  const [claimingLevel, setClaimingLevel] = useState<number | null>(null)
  const [claimError, setClaimError] = useState<string | null>(null)
  const [issuedCodes, setIssuedCodes] = useState<Record<number, IssuedCode>>({})

  const reload = useCallback(async () => {
    try {
      setData(await fetchCreatorDashboard())
      setLoadError(null)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Impossible de charger ta voie Créateur.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (initialData || !enabled) return
    void reload()
  }, [initialData, enabled, reload])

  const submit = useCallback(
    async (input: CreatorSubmissionInput): Promise<boolean> => {
      setSubmitting(true)
      setSubmitError(null)
      setSubmitSuccess(false)
      try {
        await submitCreatorContribution(input)
        setSubmitSuccess(true)
        await reload()
        return true
      } catch (err) {
        setSubmitError(err instanceof Error ? err.message : 'Impossible d’envoyer ta contribution.')
        return false
      } finally {
        setSubmitting(false)
      }
    },
    [reload],
  )

  const claim = useCallback(
    async (rewardLevel: number) => {
      setClaimingLevel(rewardLevel)
      setClaimError(null)
      try {
        const result = await claimCreatorReward(rewardLevel)
        if (result.promoCode) {
          const issued = result.promoCode
          setIssuedCodes((current) => ({ ...current, [rewardLevel]: issued }))
        }
        await reload()
      } catch (err) {
        setClaimError(err instanceof Error ? err.message : 'Impossible de réclamer la récompense.')
      } finally {
        setClaimingLevel(null)
      }
    },
    [reload],
  )

  return { data, loading, loadError, reload, submit, submitting, submitError, submitSuccess, claim, claimingLevel, claimError, issuedCodes }
}
