/**
 * Temporary offer: one velcro patch per ticket ordered from 23 to 25 December 2026 (Paris time).
 * Derived from the registration date, nothing is stored.
 *
 * Who gets a patch, for distribution (cancelled and companion bibs excluded):
 *   select email, created_at from registrations
 *   where cancelled_at is null and companion_of is null
 *     and created_at >= '2026-12-23T00:00:00+01:00' and created_at < '2026-12-26T00:00:00+01:00';
 *
 * To remove the offer: delete this file, its test, components/patch/, the `.xmas-*` block of globals.css,
 * public/images/{images,email}/patch-noel.*, lib/email/patchCampaign*, api/admin/emails/patch-offer, PatchOfferPanel,
 * the `offer=patch` branch of api/email/countdown, e2e/patch-offer.spec.ts, then fix the imports `tsc` reports.
 */
const START = Date.parse('2026-12-23T00:00:00+01:00')
export const PATCH_OFFER_END_MS = Date.parse('2026-12-26T00:00:00+01:00') // exclusive: the 25th at 23:59:59 is in

export const PATCH_OFFER_HEADLINE = 'Patch velcro offert avec chaque billet jusqu’au 25\u00a0décembre à 23h59'

export const isPatchOfferActive = (now: Date = new Date()): boolean => now.getTime() >= START && now.getTime() < PATCH_OFFER_END_MS

/** A companion bib is the same person as the ticket it comes with: no second patch. */
export const earnsPatch = (registration: { created_at?: string | null; companion_of?: string | null }): boolean =>
  !registration.companion_of && !!registration.created_at && isPatchOfferActive(new Date(registration.created_at))
