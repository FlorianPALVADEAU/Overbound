import type { SupabaseClient } from '@supabase/supabase-js'
import { AMBASSADOR_LINK_SELECT, isAmbassadorPromoRow } from '@/lib/orderPricing/mappers'

type Admin = Pick<SupabaseClient, 'from'>

/** What a bib carries beyond its ticket: the flexible option, the promo code used, the options bought. */
export interface RegistrationExtras {
  flexible: boolean
  promo: { code: string; isAmbassador: boolean } | null
  upsells: Array<{ name: string; quantity: number }>
}

export interface RegistrationExtrasSource {
  id: string
  flexible_refund: boolean | null
  promotional_code_id: string | null
}

interface PromoLookup {
  id: string
  code: string
  ambassadors?: unknown
  ambassador_codes?: unknown
}
interface UpsellLookup {
  registration_id: string
  name: string
  quantity: number | null
}

export const EMPTY_EXTRAS: RegistrationExtras = { flexible: false, promo: null, upsells: [] }

const unique = (values: Array<string | null>) => [...new Set(values.filter((value): value is string => Boolean(value)))]

/** Pure join of the three lookups, one entry per registration. */
export function buildRegistrationExtras(
  registrations: RegistrationExtrasSource[],
  promos: PromoLookup[],
  upsells: UpsellLookup[],
): Map<string, RegistrationExtras> {
  const promoById = new Map(promos.map((promo) => [promo.id, promo]))
  const upsellsByRegistration = new Map<string, UpsellLookup[]>()
  for (const upsell of upsells) {
    upsellsByRegistration.set(upsell.registration_id, [...(upsellsByRegistration.get(upsell.registration_id) ?? []), upsell])
  }
  return new Map(
    registrations.map((registration) => {
      const promo = registration.promotional_code_id ? promoById.get(registration.promotional_code_id) : undefined
      return [
        registration.id,
        {
          flexible: registration.flexible_refund === true,
          promo: promo ? { code: promo.code, isAmbassador: isAmbassadorPromoRow(promo) } : null,
          upsells: (upsellsByRegistration.get(registration.id) ?? []).map((upsell) => ({ name: upsell.name, quantity: Number(upsell.quantity ?? 1) })),
        },
      ] as const
    }),
  )
}

/** Reads the promo codes and options of a page of registrations. A failed lookup is logged, never fatal. */
export async function loadRegistrationExtras(admin: Admin, registrations: RegistrationExtrasSource[]): Promise<Map<string, RegistrationExtras>> {
  const promoIds = unique(registrations.map((row) => row.promotional_code_id))
  const registrationIds = registrations.map((row) => row.id)
  const [promosResult, upsellsResult] = await Promise.all([
    promoIds.length
      ? admin.from('promotional_codes').select(`id, code, ${AMBASSADOR_LINK_SELECT}`).in('id', promoIds)
      : Promise.resolve({ data: [] as PromoLookup[], error: null }),
    registrationIds.length
      ? admin.from('registration_upsells').select('registration_id, name, quantity').in('registration_id', registrationIds)
      : Promise.resolve({ data: [] as UpsellLookup[], error: null }),
  ])
  if (promosResult.error) console.error('[admin registration extras] promo lookup error', promosResult.error)
  // Environments without the upsell table must not break the admin lists (same guard as the upsell summary).
  if (upsellsResult.error && upsellsResult.error.code !== 'PGRST205') console.error('[admin registration extras] upsell lookup error', upsellsResult.error)
  return buildRegistrationExtras(
    registrations,
    (promosResult.data as PromoLookup[] | null) ?? [],
    (upsellsResult.data as UpsellLookup[] | null) ?? [],
  )
}

export interface OrderExtras {
  flexibleCount: number
  promoCodes: Array<{ code: string; isAmbassador: boolean }>
  upsells: Array<{ name: string; quantity: number }>
}

/** Folds the extras of an order's bibs into one summary: distinct codes, options summed by name. */
export function summarizeOrderExtras(extras: RegistrationExtras[]): OrderExtras {
  const codes = new Map<string, boolean>()
  const upsells = new Map<string, number>()
  for (const extra of extras) {
    if (extra.promo) codes.set(extra.promo.code, extra.promo.isAmbassador)
    for (const upsell of extra.upsells) upsells.set(upsell.name, (upsells.get(upsell.name) ?? 0) + upsell.quantity)
  }
  return {
    flexibleCount: extras.filter((extra) => extra.flexible).length,
    promoCodes: [...codes].map(([code, isAmbassador]) => ({ code, isAmbassador })),
    upsells: [...upsells].map(([name, quantity]) => ({ name, quantity })),
  }
}

/** Promo codes owned by an ambassador: the legacy single link and the multi-code table. */
export async function loadAmbassadorPromoCodeIds(admin: Admin): Promise<string[]> {
  const [legacy, multi] = await Promise.all([
    admin.from('ambassadors').select('promotional_code_id').not('promotional_code_id', 'is', null),
    admin.from('ambassador_promotional_codes').select('promotional_code_id'),
  ])
  if (legacy.error) throw legacy.error
  if (multi.error) throw multi.error
  const rows = [...(legacy.data ?? []), ...(multi.data ?? [])] as Array<{ promotional_code_id: string | null }>
  return unique(rows.map((row) => row.promotional_code_id))
}
