-- Les compteurs de SAS comptaient les inscriptions de TOUS les evenements partageant un ticket_id.
-- Le 2026-11-19 les billets 2026 ont ete re-pointes vers l'evenement 2027 : 267 inscriptions 2026
-- gonflaient assigned_count 2027 (285 compte pour 18 reel, SAS 12:00 a 51/50).
-- Correctif : le recomptage filtre aussi sur registration.event_id = wave.event_id.
-- A appliquer manuellement apres relecture (FDR-0009).

DO $$
DECLARE
  fn regprocedure;
  def text;
  patched text;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prokind = 'f'
      AND p.proname IN (
        'admin_cancel_registration',
        'admin_change_registration_ticket',
        'admin_confirm_ticket_change',
        'admin_move_open_registration_wave',
        'assign_selected_wave_to_registration',
        'cancel_registration_for_flexible_refund',
        'sync_registration_to_group_anchor'
      )
  LOOP
    def := pg_get_functiondef(fn);
    -- Idempotent : deja corrige, rien a faire.
    CONTINUE WHEN def ~* 'registration\.event_id\s*=\s*wave\.event_id';
    patched := regexp_replace(
      def,
      '(registration\.ticket_id\s*=\s*wave\.ticket_id)(\s+)(and)(\s+registration\.wave_index\s*=\s*wave\.wave_index)',
      '\1\2\3 registration.event_id = wave.event_id\2\3\4',
      'gi'
    );
    IF patched = def THEN
      RAISE EXCEPTION 'Recomptage introuvable dans %', fn;
    END IF;
    EXECUTE patched;
  END LOOP;
END $$;

-- Recomptage immediat, par evenement.
UPDATE public.event_waves wave
SET assigned_count = (
      SELECT count(*)::integer
      FROM public.registrations registration
      WHERE registration.ticket_id = wave.ticket_id
        AND registration.event_id = wave.event_id
        AND registration.wave_index = wave.wave_index
    ),
    updated_at = now()
WHERE wave.ticket_id IS NOT NULL;

-- Garde-fou : un billet deja vendu ne change jamais d'evenement.
-- Pour une nouvelle edition, creer de nouveaux billets, ne pas re-pointer les anciens.
CREATE OR REPLACE FUNCTION public.prevent_ticket_event_change_when_sold()
RETURNS trigger
LANGUAGE plpgsql
AS $fn$
BEGIN
  IF NEW.event_id IS DISTINCT FROM OLD.event_id
     AND EXISTS (SELECT 1 FROM public.registrations WHERE ticket_id = OLD.id) THEN
    RAISE EXCEPTION 'TICKET_EVENT_LOCKED: le billet % a des inscriptions, creer un nouveau billet pour l''autre evenement', OLD.id
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS tickets_prevent_event_change_when_sold ON public.tickets;
CREATE TRIGGER tickets_prevent_event_change_when_sold
  BEFORE UPDATE OF event_id ON public.tickets
  FOR EACH ROW EXECUTE FUNCTION public.prevent_ticket_event_change_when_sold();
