-- tickets.race_format was NULL in production: award_ambassador_points_for_order defaulted every
-- bib to 'open' (1 point), RANKED included. This only fixes the ticket column. Apply manually.
-- Ledger and points repair is a separate decision (it changes ambassador totals and rewards).
update public.tickets
set race_format = case
  when position('ranked' in lower(name)) > 0 then 'ranked'
  when position('open' in lower(name)) > 0 then 'open'
end
where race_format is null
  and (position('ranked' in lower(name)) > 0 or position('open' in lower(name)) > 0);
