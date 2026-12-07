-- Creator track for the ambassador program (decision 2026-12-07).
--
-- A second, separate ladder next to the sales ladder. Ambassadors submit a piece of content or a club
-- relay; the team grants 0 to 3 creator points (impact, not views) with a mandatory reason.
--   * The sales track is NOT touched: no change to ambassador_points_*, ambassador_sync_points,
--     ambassador_reward_levels, ambassador_program_rules or ambassador_rewards.
--   * ambassador_creator_points is an append-only ledger: corrections are new rows, never updates.
--   * Ladder and recurring rule are versioned by effective_year (same resolution as the sales track):
--     change the ladder by adding rows for a new year, never by editing the running one.
--   * Rewards expire at ambassador_program_season.ends_at, copied at earning time by the application.
--
-- Apply BEFORE deploying the matching application code. Rollback: drop the five objects below
-- (they are additive and nothing else references them).

-- ---------------------------------------------------------------------------------------------
-- 1. Rules
-- ---------------------------------------------------------------------------------------------

create table if not exists public.ambassador_creator_levels (
  effective_year integer not null check (effective_year between 2020 and 2100),
  reward_level integer not null check (reward_level between 1 and 20),
  points_required integer not null check (points_required > 0),
  reward_name text not null check (char_length(trim(reward_name)) > 0),
  description text not null,
  kind text not null check (kind in ('merch', 'discount_code', 'bib')),
  -- Discount percent for kind 'discount_code', and how long the generated code lives (null: until season end).
  discount_percent integer check (discount_percent is null or discount_percent between 1 and 100),
  code_valid_hours integer check (code_valid_hours is null or code_valid_hours > 0),
  primary key (effective_year, reward_level),
  unique (effective_year, points_required)
);

create table if not exists public.ambassador_creator_program_rules (
  effective_year integer primary key check (effective_year between 2020 and 2100),
  recurring_base_points integer not null check (recurring_base_points > 0),
  recurring_interval_points integer not null check (recurring_interval_points > 0),
  recurring_reward_name text not null default 'Dossard Open ou récompense choisie par l''équipe'
);

comment on table public.ambassador_creator_levels is
  'Creator ladder. A program year uses the rows of the latest effective_year <= that year.';
comment on table public.ambassador_creator_program_rules is
  'Recurring creator reward: one per recurring_interval_points above recurring_base_points. Same effective_year resolution as ambassador_creator_levels.';

insert into public.ambassador_creator_levels
  (effective_year, reward_level, points_required, reward_name, description, kind, discount_percent, code_valid_hours)
values
  (2027, 1, 2,  'Patch Overbound', 'Un patch Overbound offert.', 'merch', null, null),
  (2027, 2, 4,  'Code -30 % valable 24 h', 'Un code de -30 % sur les dossards, valable 24 heures.', 'discount_code', 30, 24),
  (2027, 3, 6,  'T-shirt Overbound', 'Un T-shirt Overbound offert.', 'merch', null, null),
  (2027, 4, 9,  'Code -50 %', 'Un code de -50 % sur un dossard.', 'discount_code', 50, null),
  (2027, 5, 12, 'Dossard Open', 'Un dossard Open offert.', 'bib', null, null)
on conflict (effective_year, reward_level) do nothing;

insert into public.ambassador_creator_program_rules (effective_year, recurring_base_points, recurring_interval_points)
values (2027, 12, 8)
on conflict (effective_year) do nothing;

-- ---------------------------------------------------------------------------------------------
-- 2. Submissions
-- ---------------------------------------------------------------------------------------------

create table if not exists public.ambassador_creator_submissions (
  id uuid primary key default gen_random_uuid(),
  ambassador_id uuid not null references public.ambassadors(id) on delete restrict,
  program_year integer not null check (program_year between 2020 and 2100),
  kind text not null check (kind in ('content', 'relay')),
  url text,
  normalized_url text,
  contact_name text,
  note text not null default '' check (char_length(note) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  points_awarded integer not null default 0 check (points_awarded between 0 and 3),
  decision_reason text,
  decided_by uuid references public.profiles(id) on delete restrict,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check (kind <> 'content' or url is not null),
  check (kind <> 'relay' or (contact_name is not null and char_length(trim(contact_name)) > 0)),
  check (status = 'pending' or (decision_reason is not null and char_length(trim(decision_reason)) >= 3 and decided_by is not null and decided_at is not null)),
  check (status = 'approved' or points_awarded = 0)
);

-- One submission per normalized link and ambassador: the same video cannot be paid twice.
create unique index if not exists ambassador_creator_submissions_unique_url
  on public.ambassador_creator_submissions (ambassador_id, normalized_url)
  where normalized_url is not null;

create index if not exists ambassador_creator_submissions_status_idx
  on public.ambassador_creator_submissions (status, created_at);
create index if not exists ambassador_creator_submissions_ambassador_idx
  on public.ambassador_creator_submissions (ambassador_id, created_at desc);

-- ---------------------------------------------------------------------------------------------
-- 3. Points ledger (append only)
-- ---------------------------------------------------------------------------------------------

create table if not exists public.ambassador_creator_points (
  id uuid primary key default gen_random_uuid(),
  ambassador_id uuid not null references public.ambassadors(id) on delete restrict,
  program_year integer not null check (program_year between 2020 and 2100),
  points integer not null check (points between -100 and 100 and points <> 0),
  kind text not null check (kind in ('submission', 'bonus')),
  reason text not null check (char_length(trim(reason)) between 3 and 1000),
  submission_id uuid references public.ambassador_creator_submissions(id) on delete restrict,
  actor_profile_id uuid not null references public.profiles(id) on delete restrict,
  idempotency_key uuid not null unique,
  created_at timestamptz not null default now(),
  check (kind <> 'submission' or submission_id is not null)
);

create index if not exists ambassador_creator_points_ambassador_idx
  on public.ambassador_creator_points (ambassador_id, program_year);

-- A submission is paid once.
create unique index if not exists ambassador_creator_points_one_per_submission
  on public.ambassador_creator_points (submission_id)
  where kind = 'submission';

create or replace function public.ambassador_creator_ledger_is_append_only()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  raise exception 'ambassador_creator_points is append only: add a correcting row instead';
end;
$$;

drop trigger if exists ambassador_creator_points_no_update on public.ambassador_creator_points;
create trigger ambassador_creator_points_no_update
  before update or delete on public.ambassador_creator_points
  for each row execute function public.ambassador_creator_ledger_is_append_only();

create or replace function public.creator_total_points(p_ambassador_id uuid, p_program_year integer)
returns integer
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(sum(points), 0)::integer
  from public.ambassador_creator_points
  where ambassador_id = p_ambassador_id and program_year = p_program_year;
$$;

-- ---------------------------------------------------------------------------------------------
-- 4. Rewards
-- ---------------------------------------------------------------------------------------------

create table if not exists public.ambassador_creator_rewards (
  id uuid primary key default gen_random_uuid(),
  ambassador_id uuid not null references public.ambassadors(id) on delete restrict,
  program_year integer not null check (program_year between 2020 and 2100),
  reward_level integer not null check (reward_level >= 1),
  reward_name text not null check (char_length(trim(reward_name)) > 0),
  kind text not null check (kind in ('merch', 'discount_code', 'bib')),
  points_required integer not null check (points_required > 0),
  status text not null default 'earned' check (status in ('earned', 'claimed', 'fulfilled', 'cancelled')),
  earned_at timestamptz not null default now(),
  expires_at timestamptz,
  claimed_at timestamptz,
  fulfilled_at timestamptz,
  promo_code_id uuid references public.promotional_codes(id) on delete set null,
  unique (ambassador_id, program_year, reward_level)
);

create index if not exists ambassador_creator_rewards_ambassador_idx
  on public.ambassador_creator_rewards (ambassador_id, program_year);

-- ---------------------------------------------------------------------------------------------
-- 5. Access: service_role only, like the rest of the program
-- ---------------------------------------------------------------------------------------------

alter table public.ambassador_creator_levels enable row level security;
alter table public.ambassador_creator_program_rules enable row level security;
alter table public.ambassador_creator_submissions enable row level security;
alter table public.ambassador_creator_points enable row level security;
alter table public.ambassador_creator_rewards enable row level security;

revoke all on public.ambassador_creator_levels,
              public.ambassador_creator_program_rules,
              public.ambassador_creator_submissions,
              public.ambassador_creator_points,
              public.ambassador_creator_rewards
  from public, anon, authenticated;

grant select on public.ambassador_creator_levels, public.ambassador_creator_program_rules to service_role;
grant select, insert, update on public.ambassador_creator_submissions to service_role;
grant select, insert on public.ambassador_creator_points to service_role;
grant select, insert, update on public.ambassador_creator_rewards to service_role;

revoke all on function public.creator_total_points(uuid, integer) from public, anon, authenticated;
grant execute on function public.creator_total_points(uuid, integer) to service_role;
