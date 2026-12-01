import { parseInviteCode } from './invite'

const INVITE_STORAGE_KEY = 'overbound-group-invite'
const INVITE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000

type StoredInvite = { code: string; capturedAt: string }

const isExpired = (capturedAt: string): boolean => {
  const capturedAtMs = new Date(capturedAt).getTime()
  return Number.isNaN(capturedAtMs) || Date.now() - capturedAtMs > INVITE_MAX_AGE_MS
}

/**
 * Keeps the group invite of the landing URL for 30 days, like the ambassador code: the link often opens in an
 * in-app browser (Instagram), and email confirmation sends the visitor back without the query string.
 */
export const rememberInviteCode = (code: string): void => {
  if (typeof window === 'undefined') return
  const parsed = parseInviteCode(code)
  if (!parsed) return
  const payload: StoredInvite = { code: parsed, capturedAt: new Date().toISOString() }
  try {
    window.localStorage.setItem(INVITE_STORAGE_KEY, JSON.stringify(payload))
  } catch {
    // Storage unavailable (private mode, quota): the link itself still works.
  }
}

export const readRememberedInviteCode = (): string | null => {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(INVITE_STORAGE_KEY)
    if (!raw) return null
    const stored = JSON.parse(raw) as StoredInvite
    if (!stored?.code || isExpired(stored.capturedAt)) {
      window.localStorage.removeItem(INVITE_STORAGE_KEY)
      return null
    }
    return parseInviteCode(stored.code)
  } catch {
    return null
  }
}

export const forgetInviteCode = (): void => {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(INVITE_STORAGE_KEY)
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}
