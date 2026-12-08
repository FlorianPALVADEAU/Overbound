-- Confirmation d'un changement de SAS par l'admin (lot confirmation du panneau
-- "Prévisualiser un changement de SAS"). Réutilise le registre idempotent
-- admin_operation_commands : commande unique par (organization_id, command_id),
-- mutation et audit dans la même transaction, snapshot avant/après.
-- Aucun mouvement financier. A appliquer manuellement après relecture (FDR-0009),
-- avant le déploiement du code qui appelle la RPC.

DO $$
DECLARE
  v_constraint text;
BEGIN
  FOR v_constraint IN
    SELECT con.conname
    FROM pg_constraint con
    WHERE con.conrelid = 'public.admin_operation_commands'::regclass
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%operation_kind%'
  LOOP
    EXECUTE format('ALTER TABLE public.admin_operation_commands DROP CONSTRAINT %I', v_constraint);
  END LOOP;
END $$;

ALTER TABLE public.admin_operation_commands
  ADD CONSTRAINT admin_operation_commands_operation_kind_check
  CHECK (operation_kind IN ('CHANGE_TICKET', 'CHANGE_WAVE'));

CREATE OR REPLACE FUNCTION public.admin_confirm_wave_change(
  p_organization_id uuid,
  p_event_id uuid,
  p_registration_id uuid,
  p_target_wave_index integer,
  p_command_id uuid,
  p_preview_id text,
  p_reason text,
  p_actor_id uuid,
  p_expected_wave_index integer,
  p_expected_start_time timestamptz,
  p_request_hash text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_existing public.admin_operation_commands;
  v_registration record;
  v_before jsonb;
  v_after jsonb;
  v_command_row_id uuid;
BEGIN
  SELECT * INTO v_existing
  FROM public.admin_operation_commands command
  WHERE command.organization_id = p_organization_id
    AND command.command_id = p_command_id;

  IF v_existing.id IS NOT NULL THEN
    IF v_existing.request_hash <> p_request_hash THEN
      RAISE EXCEPTION 'Command id already used with a different payload' USING ERRCODE = '23505';
    END IF;
    RETURN jsonb_build_object(
      'commandId', v_existing.command_id,
      'status', v_existing.status,
      'registrationId', v_existing.registration_id,
      'waveIndex', (v_existing.after_snapshot ->> 'wave_index')::integer,
      'startTime', v_existing.after_snapshot ->> 'start_time',
      'replayed', true
    );
  END IF;

  SELECT registration.id, registration.ticket_id, registration.wave_index,
         registration.wave_position, registration.wave_capacity, registration.start_time
  INTO v_registration
  FROM public.registrations registration
  JOIN public.events event ON event.id = registration.event_id
  WHERE registration.id = p_registration_id
    AND registration.event_id = p_event_id
    AND event.organization_id = p_organization_id
  FOR UPDATE;

  IF v_registration.id IS NULL THEN
    RAISE EXCEPTION 'Registration not found in organization' USING ERRCODE = 'P0002';
  END IF;
  IF v_registration.wave_index IS DISTINCT FROM p_expected_wave_index
     OR v_registration.start_time IS DISTINCT FROM p_expected_start_time THEN
    RAISE EXCEPTION 'Registration changed since preview' USING ERRCODE = '40001';
  END IF;
  IF v_registration.wave_index IS NOT DISTINCT FROM p_target_wave_index THEN
    RAISE EXCEPTION 'Registration is already on this wave' USING ERRCODE = '22023';
  END IF;

  v_before := jsonb_build_object(
    'ticket_id', v_registration.ticket_id,
    'wave_index', v_registration.wave_index,
    'wave_position', v_registration.wave_position,
    'wave_capacity', v_registration.wave_capacity,
    'start_time', v_registration.start_time
  );

  INSERT INTO public.admin_operation_commands (
    organization_id, event_id, registration_id, command_id, preview_id,
    operation_kind, policy_variant, status, reason, requested_by,
    request_hash, before_snapshot
  ) VALUES (
    p_organization_id, p_event_id, p_registration_id, p_command_id, p_preview_id,
    'CHANGE_WAVE', 'NO_MOVEMENT', 'PENDING', p_reason, p_actor_id,
    p_request_hash, v_before
  ) RETURNING id INTO v_command_row_id;

  -- Verrous, capacité, SAS fermée, ancre de groupe, mode "wave" et recomptage
  -- des compteurs sont portés par la RPC existante (une seule source).
  PERFORM public.admin_move_open_registration_wave(p_registration_id, p_target_wave_index);

  SELECT jsonb_build_object(
    'ticket_id', registration.ticket_id,
    'wave_index', registration.wave_index,
    'wave_position', registration.wave_position,
    'wave_capacity', registration.wave_capacity,
    'start_time', registration.start_time
  ) INTO v_after
  FROM public.registrations registration
  WHERE registration.id = p_registration_id;

  UPDATE public.admin_operation_commands
  SET status = 'SUCCEEDED', after_snapshot = v_after, completed_at = now()
  WHERE id = v_command_row_id;

  RETURN jsonb_build_object(
    'commandId', p_command_id,
    'status', 'SUCCEEDED',
    'registrationId', p_registration_id,
    'waveIndex', (v_after ->> 'wave_index')::integer,
    'startTime', v_after ->> 'start_time',
    'replayed', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_confirm_wave_change(uuid, uuid, uuid, integer, uuid, text, text, uuid, integer, timestamptz, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_confirm_wave_change(uuid, uuid, uuid, integer, uuid, text, text, uuid, integer, timestamptz, text) TO service_role;
