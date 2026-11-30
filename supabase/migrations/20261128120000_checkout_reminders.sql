-- One reminder email a visitor asked for from the checkout ("rappelle-moi pour finir").
-- Purpose-limited on purpose: one email per address and event, the row is purged after 30 days by the reminders cron.
-- It creates no marketing consent and writes nothing to list_subscriptions.
-- Service role only: the table has RLS enabled and no policy.

create table if not exists public.checkout_reminders (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email) and length(email) <= 254),
  event_id uuid not null references public.events(id) on delete cascade,
  ticket_id uuid references public.tickets(id) on delete set null,
  consent_text text not null,
  consented_at timestamptz not null default now(),
  send_after timestamptz not null,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (email, event_id)
);

create index if not exists checkout_reminders_due_idx
  on public.checkout_reminders (send_after) where sent_at is null;

alter table public.checkout_reminders enable row level security;
revoke all on public.checkout_reminders from anon, authenticated;
grant select, insert, update, delete on public.checkout_reminders to service_role;
