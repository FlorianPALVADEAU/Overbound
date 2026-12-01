-- Companion bibs carry no promo code on purpose (they earn no ambassador points), so the
-- "one promo source per order" trigger rejected them whenever the RANKED bib used a code.
-- A companion bib is neither checked nor counted as a sibling.
-- Code unchanged: this migration alone unblocks the inserts.

create or replace function public.enforce_single_promocode_per_order()
returns trigger
language plpgsql
set search_path to 'public'
as $$
declare
  v_existing uuid;
begin
  if new.order_id is null or new.companion_of is not null then
    return new;
  end if;

  select r.promotional_code_id
  into v_existing
  from registrations r
  where r.order_id = new.order_id
    and r.companion_of is null
    and r.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid)
  limit 1;

  if found and coalesce(v_existing, '00000000-0000-0000-0000-000000000000'::uuid)
      <> coalesce(new.promotional_code_id, '00000000-0000-0000-0000-000000000000'::uuid) then
    raise exception 'Une seule source de code promotionnel est autorisee par commande.';
  end if;

  return new;
end;
$$;
