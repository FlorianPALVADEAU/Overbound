-- Repair of ambassador_points_events rows written with race_format 'open' for RANKED bibs
-- (tickets.race_format was NULL, see 20261201170000). Apply AFTER 20261201170000, manually, after review.
--
-- Adrien Lucet (registration bd838e05) was already in Julien Damiani's ledger (as open, 1 pt) when a
-- manual adjustment (62f4e05f, +2 pts, +1 ranked, 2026-12-01 19:25) added him again. Fixing the ledger
-- first, then setting Damiani's season totals to the ledger value, cancels that double count.
-- The adjustment row is kept (append-only audit); a compensating adjustment is written by the RPC.
--
-- Expected result (verified by dry run on production, 2026-12-01):
--   Damiani   24 -> 25   (19 open, 3 ranked)   crosses level 25
--   Trincaz   17 -> 18
--   Léauthaud  4 ->  5                          crosses level 5

do $$
declare
  v_rows integer;
  v_amb record;
begin
  -- Only the 5 rows seen in the dry run, only if still wrong.
  update public.ambassador_points_events e
  set race_format = 'ranked', points = 2
  from public.registrations r
  where r.id = e.registration_id
    and e.revoked_at is null
    and e.race_format = 'open'
    and e.registration_id in (
      'bd838e05-49b3-4fcf-ade2-d209d9e9aa5d', '57026d2d-634a-4f65-b368-cab30d0fb304',
      'd4874d95-3939-423d-954b-00082566b3f2', 'c453b6f3-487a-4a13-a370-e9123c4d60b2',
      'f5bc3363-1eab-4c79-a284-dbfae5ac7011');
  get diagnostics v_rows = row_count;
  if v_rows <> 5 then
    raise exception 'expected 5 ledger rows to repair, got % (already repaired or data changed)', v_rows;
  end if;

  for v_amb in
    select distinct ambassador_id from public.ambassador_points_events
    where registration_id in (
      'bd838e05-49b3-4fcf-ade2-d209d9e9aa5d', 'c453b6f3-487a-4a13-a370-e9123c4d60b2',
      'f5bc3363-1eab-4c79-a284-dbfae5ac7011')
  loop
    perform public.ambassador_sync_points(v_amb.ambassador_id, 2027);
  end loop;

  -- Damiani: ledger is now 25 pts, 19 open, 3 ranked; the manual adjustment adds +2 / +1 ranked on top.
  -- Set the season totals back to the ledger value.
  perform public.admin_adjust_ambassador_points(
    'cb40684c-b894-4256-8cd9-b717a524eaa0', 2027, 25, 19, 3,
    'Correction double compte Adrien Lucet (déjà au ledger, ajout manuel du 2026-12-01 annulé)',
    '7646452e-e3bc-44e3-8861-c81d39ac2011',
    'a3c1f7e2-5d0b-4c9a-9e61-2b7f4d8c1a05');

  -- Creates the rewards now justified (Damiani level 25, Léauthaud level 5). Remove these lines
  -- to hold the rewards back.
  perform public.ambassador_reconcile_rewards('cb40684c-b894-4256-8cd9-b717a524eaa0', 2027);
  perform public.ambassador_reconcile_rewards('702f95f1-63c6-4e29-a60a-18996834bfc4', 2027);
  perform public.ambassador_reconcile_rewards('f06f4c12-ebc6-439f-a11e-8841520f469e', 2027);
end;
$$;
