-- Un ambassadeur créé depuis la liste des utilisateurs (PATCH /api/admin/users/[id]) n'avait son code
-- que dans l'ancienne colonne ambassadors.promotional_code_id. award_ambassador_points_for_order ne lit
-- que ambassador_promotional_codes : ses filleuls ne rapportaient aucun point.
--
-- 1. Trigger : tout code posé sur ambassadors.promotional_code_id est recopié dans
--    ambassador_promotional_codes et devient le code courant. Couvre toutes les routes d'écriture.
-- 2. Rattrapage : liens manquants recopiés, points des commandes de la saison attribués (idempotent).
--
-- À appliquer manuellement après relecture. Idempotente.

create or replace function public.ambassadors_sync_legacy_promo_code()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.promotional_code_id is null then
    return new;
  end if;

  update public.ambassador_promotional_codes
  set is_current = false
  where ambassador_id = new.id
    and promotional_code_id <> new.promotional_code_id
    and is_current;

  insert into public.ambassador_promotional_codes (ambassador_id, promotional_code_id, is_current)
  values (new.id, new.promotional_code_id, true)
  on conflict (ambassador_id, promotional_code_id) do update set is_current = true;

  return new;
end;
$$;

revoke all on function public.ambassadors_sync_legacy_promo_code() from public, anon, authenticated;

drop trigger if exists ambassadors_sync_legacy_promo_code_trigger on public.ambassadors;
create trigger ambassadors_sync_legacy_promo_code_trigger
after insert or update of promotional_code_id on public.ambassadors
for each row execute function public.ambassadors_sync_legacy_promo_code();

-- Rattrapage : ambassadeurs dont le code n'existe que dans l'ancienne colonne.
with missing as (
  select a.id as ambassador_id, a.promotional_code_id
  from public.ambassadors a
  where a.promotional_code_id is not null
    and not exists (
      select 1 from public.ambassador_promotional_codes apc
      where apc.ambassador_id = a.id and apc.promotional_code_id = a.promotional_code_id
    )
), inserted as (
  insert into public.ambassador_promotional_codes (ambassador_id, promotional_code_id, is_current)
  select m.ambassador_id, m.promotional_code_id,
    not exists (
      select 1 from public.ambassador_promotional_codes c
      where c.ambassador_id = m.ambassador_id and c.is_current
    )
  from missing m
  on conflict (ambassador_id, promotional_code_id) do nothing
  returning promotional_code_id
)
select count(*) from inserted;

-- Points des commandes payées de la saison portant l'un de ces codes. L'insert est idempotent
-- (unique ambassadeur + inscription) : les commandes déjà créditées ne bougent pas.
do $$
declare
  v_order uuid;
begin
  for v_order in
    select distinct o.id
    from public.orders o
    join public.registrations r on r.order_id = o.id
    join public.ambassadors a on a.promotional_code_id = r.promotional_code_id
    where lower(coalesce(o.status, '')) = 'paid'
      and o.created_at >= public.ambassador_season_started_at()
  loop
    perform public.award_ambassador_points_for_order(v_order);
  end loop;
end;
$$;
