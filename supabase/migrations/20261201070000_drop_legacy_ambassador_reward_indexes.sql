-- Two legacy unique indexes on (ambassador_id, reward_level) predate the continuous season: they ignore
-- program_year, so a reward kept from season 2026 (claimed / fulfilled, read-only history) blocks the same
-- level in season 2027. ambassador_reconcile_rewards inserts with ON CONFLICT (ambassador_id, program_year,
-- reward_level) DO NOTHING, which only absorbs the year-scoped key: the legacy indexes raised 23505, the
-- trigger on registrations rolled back the insert, and the customer had paid with no registration.
--
-- Uniqueness per season stays guaranteed by ambassador_rewards_ambassador_year_level_key.
--
-- Applied manually in production on 2026-12-01 at the opening of ticket sales. Idempotent.

drop index if exists public.ambassador_rewards_level_unique;
drop index if exists public.ambassador_rewards_ambassador_level_uidx;
