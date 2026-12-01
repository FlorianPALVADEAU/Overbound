import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Regression, 2026-12-01: an ambassador created from the admin user list (PATCH /api/admin/users/[id])
 * only got ambassadors.promotional_code_id. award_ambassador_points_for_order reads
 * ambassador_promotional_codes, so their referrals earned no points.
 *
 * The invariant lives in the database, and the app cannot prove it without a live Postgres. This test
 * pins the migration that enforces it, so the trigger cannot be dropped or weakened unnoticed.
 */
const migration = readFileSync(
  join(process.cwd(), 'supabase/migrations/20261201190000_ambassador_legacy_code_sync.sql'),
  'utf8',
)

describe('ambassador legacy promo code sync migration', () => {
  it('copies the legacy code into ambassador_promotional_codes and makes it current', () => {
    expect(migration).toMatch(/insert into public\.ambassador_promotional_codes/i)
    expect(migration).toMatch(/values \(new\.id, new\.promotional_code_id, true\)/i)
    expect(migration).toMatch(/on conflict \(ambassador_id, promotional_code_id\) do update set is_current = true/i)
  })

  it('keeps one current code by demoting the previous one instead of deleting it', () => {
    expect(migration).toMatch(/set is_current = false/i)
    expect(migration).not.toMatch(/delete from public\.ambassador_promotional_codes/i)
  })

  it('fires on insert and on every change of the legacy column', () => {
    expect(migration).toMatch(/after insert or update of promotional_code_id on public\.ambassadors/i)
  })

  it('backfills ambassadors that only have the legacy link, then re-awards the season orders', () => {
    expect(migration).toMatch(/not exists \(\s*select 1 from public\.ambassador_promotional_codes apc/i)
    expect(migration).toMatch(/perform public\.award_ambassador_points_for_order/i)
  })

  it('is not callable by API roles', () => {
    expect(migration).toMatch(
      /revoke all on function public\.ambassadors_sync_legacy_promo_code\(\) from public, anon, authenticated/i,
    )
  })
})
