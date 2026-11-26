-- Real, short seat reservation while a visitor fills the checkout (15 minutes).
--
-- A hold takes seats out of what other visitors can buy, nothing else: it creates no registration and no
-- order. It is identified by a random key kept in the visitor's browser (the visitor is not signed in yet),
-- so it is bounded three ways: one hold per browser and event, a ceiling on the seats held at once for an
-- event, and a ceiling per IP. Reaching a ceiling is not an error: the visitor simply gets no reservation.
-- The expiry is set once, at creation, and never extended: changing the number of tickets does not renew it.
--
-- Written for review: apply manually after reading, before deploying the code that calls it.

create table if not exists public.checkout_seat_holds (
  event_id uuid not null references public.events(id) on delete cascade,
  holder_key text not null check (char_length(holder_key) between 16 and 64),
  seats integer not null check (seats between 1 and 100),
  ip_hash text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  primary key (event_id, holder_key)
);

create index if not exists checkout_seat_holds_event_expires_idx
  on public.checkout_seat_holds (event_id, expires_at);

comment on table public.checkout_seat_holds is
  'Seats temporarily held for a visitor in the checkout. Not a registration: expires on its own, counted against capacity until then.';

alter table public.checkout_seat_holds enable row level security;
revoke all on public.checkout_seat_holds from public, anon, authenticated;
grant select, insert, update, delete on public.checkout_seat_holds to service_role;

-- Takes or adjusts the hold of one browser. The event row is locked, so two visitors cannot both take the last seats.
create or replace function public.reserve_checkout_seats(
  p_event_id uuid,
  p_holder_key text,
  p_seats integer,
  p_ip_hash text,
  p_ttl_seconds integer,
  p_max_hold_ratio numeric,
  p_max_seats_per_ip integer
)
returns table (out_held boolean, out_reason text, out_seats integer, out_expires_at timestamptz)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_capacity integer;
  v_registered integer;
  v_others integer;
  v_same_ip integer;
  v_ceiling integer;
  v_expires timestamptz;
begin
  select e.capacity into v_capacity from public.events e where e.id = p_event_id for update;
  if not found or v_capacity is null or v_capacity <= 0 then
    return query select false, 'NO_CAPACITY'::text, 0, null::timestamptz;
    return;
  end if;

  delete from public.checkout_seat_holds h where h.event_id = p_event_id and h.expires_at <= now();

  select count(*) into v_registered
    from public.registrations r where r.event_id = p_event_id and r.cancelled_at is null;
  select coalesce(sum(h.seats), 0) into v_others
    from public.checkout_seat_holds h where h.event_id = p_event_id and h.holder_key <> p_holder_key;
  select coalesce(sum(h.seats), 0) into v_same_ip
    from public.checkout_seat_holds h
    where h.event_id = p_event_id and h.ip_hash = p_ip_hash and h.holder_key <> p_holder_key;

  if v_registered + v_others + p_seats > v_capacity then
    return query select false, 'SOLD_OUT'::text, 0, null::timestamptz;
    return;
  end if;

  v_ceiling := greatest(ceil(v_capacity * p_max_hold_ratio)::integer, 1);
  if v_others + p_seats > v_ceiling then
    return query select false, 'HOLD_CEILING'::text, 0, null::timestamptz;
    return;
  end if;

  if v_same_ip + p_seats > p_max_seats_per_ip then
    return query select false, 'IP_CEILING'::text, 0, null::timestamptz;
    return;
  end if;

  update public.checkout_seat_holds h
     set seats = p_seats
   where h.event_id = p_event_id and h.holder_key = p_holder_key
   returning h.expires_at into v_expires;

  if not found then
    v_expires := now() + make_interval(secs => p_ttl_seconds);
    insert into public.checkout_seat_holds (event_id, holder_key, seats, ip_hash, expires_at)
      values (p_event_id, p_holder_key, p_seats, p_ip_hash, v_expires);
  end if;

  return query select true, 'HELD'::text, p_seats, v_expires;
end;
$$;

create or replace function public.release_checkout_seats(p_event_id uuid, p_holder_key text)
returns void
language sql
security invoker
set search_path = public
as $$
  delete from public.checkout_seat_holds h where h.event_id = p_event_id and h.holder_key = p_holder_key;
$$;

revoke all on function public.reserve_checkout_seats(uuid, text, integer, text, integer, numeric, integer) from public, anon, authenticated;
revoke all on function public.release_checkout_seats(uuid, text) from public, anon, authenticated;
grant execute on function public.reserve_checkout_seats(uuid, text, integer, text, integer, numeric, integer) to service_role;
grant execute on function public.release_checkout_seats(uuid, text) to service_role;
