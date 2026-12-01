'use client'

import { useEffect, useState } from 'react'
import { forgetInviteCode, readRememberedInviteCode, rememberInviteCode } from '@/lib/groups/inviteStorage'

/**
 * The group the visitor was invited to: the link's `?invite=` code, else the one remembered from an earlier
 * visit. Read after mount so the server and first client render agree.
 */
export function usePendingInvite(urlCode: string | null) {
  const [code, setCode] = useState<string | null>(urlCode)

  useEffect(() => {
    if (urlCode) {
      rememberInviteCode(urlCode)
      setCode(urlCode)
      return
    }
    setCode(readRememberedInviteCode())
  }, [urlCode])

  const dismiss = () => {
    forgetInviteCode()
    setCode(null)
  }

  return { code, dismiss }
}
