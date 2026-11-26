const STORAGE_KEY = 'overbound-checkout-holder'

/**
 * Random key identifying this browser's seat hold. It proves nothing and unlocks nothing: it only
 * lets the server tell "my own held seats" from "someone else's". Null where storage is unavailable.
 */
export const getHolderKey = (): string | null => {
  if (typeof window === 'undefined') return null
  try {
    const existing = window.localStorage.getItem(STORAGE_KEY)
    if (existing && existing.length >= 16) return existing
    const created = crypto.randomUUID()
    window.localStorage.setItem(STORAGE_KEY, created)
    return created
  } catch {
    return null
  }
}
