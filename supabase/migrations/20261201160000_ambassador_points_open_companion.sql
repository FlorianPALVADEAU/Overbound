-- Decision 2026-12-01 (owner): an OPEN companion bib earns ambassador points like any other bib.
-- The companion carries no promotional_code_id on purpose (single promo source per order), so it
-- inherits the code of the RANKED bib it is linked to (companion_of). 1 point (OPEN), idempotent
-- per (ambassador, registration). Same function as 20261102120000, only the code join changes.
-- Apply manually after review. The backfill below credits companions already sold this season.

create or replace function public.award_ambassador_points_for_order(p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_season integer := public.ambassador_current_season();
  v_started_at timestamptz := public.ambassador_season_started_at();
  v_affected record;
begin
  if p_order_id is null then
    raise exception 'order id is required';
  end if;

  -- Not retroactive: an order created before the season started never earns points.
  -- Self-referral = the participant's email is the ambassador's own account email.
  insert into public.ambassador_points_events
    (ambassador_id, order_id, registration_id, race_format, points, program_year)
  select
    apc.ambassador_id,
    o.id,
    r.id,
    coalesce(t.race_format, 'open'),
    case when coalesce(t.race_format, 'open') = 'ranked' then 2 else 1 end,
    v_season
  from public.registrations r
  join public.orders o on o.id = r.order_id
  left join public.registrations parent on parent.id = r.companion_of
  join public.ambassador_promotional_codes apc
    on apc.promotional_code_id = coalesce(r.promotional_code_id, parent.promotional_code_id)
  join public.ambassadors a on a.id = apc.ambassador_id and a.is_active = true
  join auth.users account on account.id = a.profile_id
  left join public.tickets t on t.id = r.ticket_id
  where r.order_id = p_order_id
    and o.created_at >= v_started_at
    and lower(coalesce(o.status, '')) = 'paid'
    and coalesce(o.amount_total, 0) > 0
    and r.cancelled_at is null
    and lower(coalesce(r.email, '')) is distinct from lower(coalesce(account.email, ''))
  on conflict (ambassador_id, registration_id) do nothing;

  for v_affected in
    select distinct ambassador_id, program_year
    from public.ambassador_points_events
    where order_id = p_order_id
  loop
    perform public.ambassador_sync_points(v_affected.ambassador_id, v_affected.program_year);
    perform public.ambassador_reconcile_rewards(v_affected.ambassador_id, v_affected.program_year);
  end loop;
end;
$$;

revoke all on function public.award_ambassador_points_for_order(uuid) from public, anon, authenticated;
grant execute on function public.award_ambassador_points_for_order(uuid) to service_role;

-- Backfill: companions of a coded bib, already paid, not yet in the ledger.
do $$
declare
  v_order uuid;
begin
  for v_order in
    select distinct c.order_id
    from public.registrations c
    join public.registrations p on p.id = c.companion_of
    where p.promotional_code_id is not null and c.order_id is not null
  loop
    perform public.award_ambassador_points_for_order(v_order);
  end loop;
end;
$$;
