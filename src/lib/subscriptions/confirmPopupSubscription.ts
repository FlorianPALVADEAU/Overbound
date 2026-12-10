import type { SupabaseClient } from '@supabase/supabase-js'
import { selectPopupConsentLists } from './popupConsent'

type Admin = Pick<SupabaseClient, 'from'>

/**
 * Writes the popup sign-up once the owner of the address confirmed it. Idempotent: lists the
 * address is already on are left alone, so a link clicked twice changes nothing. The `source`
 * keeps the proof of consent (`hasProvenConsent` ignores rows without it).
 */
export async function confirmPopupSubscription(
  admin: Admin,
  data: { email: string; firstName: string; promotionId: string },
  now: Date = new Date(),
): Promise<{ listsCount: number; created: number }> {
  const { data: allLists, error: listsError } = await admin.from('distribution_lists').select('id, slug').eq('active', true)
  if (listsError) throw listsError
  const lists = selectPopupConsentLists((allLists ?? []) as Array<{ id: string; slug: string }>)
  if (lists.length === 0) throw new Error('No popup consent list is active')

  const { data: existing, error: existingError } = await admin
    .from('list_subscriptions')
    .select('list_id')
    .eq('email', data.email)
    .in('list_id', lists.map((list) => list.id))
  if (existingError) throw existingError
  const known = new Set((existing ?? []).map((row: { list_id: string }) => row.list_id))

  const rows = lists
    .filter((list) => !known.has(list.id))
    .map((list) => ({
      list_id: list.id,
      user_id: null,
      email: data.email,
      first_name: data.firstName,
      last_name: null,
      subscribed: true,
      subscribed_at: now.toISOString(),
      source: `popup-${data.promotionId}`,
    }))

  if (rows.length > 0) {
    const { error } = await admin.from('list_subscriptions').insert(rows)
    if (error) throw error
  }
  return { listsCount: lists.length, created: rows.length }
}
