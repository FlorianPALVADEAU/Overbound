-- Changement de billet : aligner format, dossard et depart sur le billet cible.
--
-- Constat (2026-12-09, commande 3109a677, OPEN vers RANKED) : admin_confirm_ticket_change
-- ne changeait que ticket_id. Restaient l'ancien registrations.race_format, le
-- dossard hors de la plage du nouveau format et, sur un billet a depart fixe avec
-- departure_change_policy = 'preserve', l'ancienne vague et l'ancien start_time.
--
-- Correctifs :
--   1. Si le format du billet cible differe de celui de l'inscription, le dossard
--      est reattribue dans la plage du nouveau format (transfer_bib_number, qui
--      met aussi registrations.race_format). Plage : RANKED 1..ranked_bib_capacity,
--      OPEN ranked_bib_capacity+1..capacity (voir 20261012100000_bib_single_range.sql).
--   2. Un billet a depart fixe place toujours start_time au depart fixe et efface
--      la vague, quelle que soit la politique (preserve n'a pas de sens : l'ancienne
--      vague n'existe pas sur un depart fixe).
--
-- Le recomptage des vagues garde le filtre event_id de 20261201130000.
-- A RELIRE puis appliquer manuellement avant le deploiement (FDR-0009).
-- Retour arriere : reappliquer la definition de 20260920172444_ticket_scoped_event_waves.sql.
CREATE OR REPLACE FUNCTION public.admin_confirm_ticket_change(
  p_organization_id uuid,
  p_event_id uuid,
  p_registration_id uuid,
  p_target_ticket_id uuid,
  p_command_id uuid,
  p_preview_id text,
  p_reason text,
  p_actor_id uuid,
  p_expected_ticket_id uuid,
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
  v_target record;
  v_anchor_wave_index integer;
  v_before jsonb;
  v_after jsonb;
  v_command_row_id uuid;
  v_preserved_wave_index integer;
  v_fixed_start_time timestamptz;
  v_event record;
  v_min_bib integer;
  v_max_bib integer;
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
      'ticketId', (v_existing.after_snapshot ->> 'ticket_id')::uuid
    );
  END IF;

  SELECT registration.id,
         registration.event_id,
         registration.ticket_id,
         registration.user_id,
         registration.wave_index,
         registration.wave_position,
         registration.wave_capacity,
         registration.start_time,
         registration.race_format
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
  IF v_registration.ticket_id IS DISTINCT FROM p_expected_ticket_id
     OR v_registration.wave_index IS DISTINCT FROM p_expected_wave_index
     OR v_registration.start_time IS DISTINCT FROM p_expected_start_time THEN
    RAISE EXCEPTION 'Registration changed since preview' USING ERRCODE = '40001';
  END IF;

  SELECT ticket.id, ticket.operations_config, ticket.race_format
  INTO v_target
  FROM public.tickets ticket
  WHERE ticket.id = p_target_ticket_id
    AND ticket.event_id = p_event_id
    AND ticket.organization_id = p_organization_id;

  IF v_target.id IS NULL OR v_target.id = v_registration.ticket_id THEN
    RAISE EXCEPTION 'Target ticket is invalid' USING ERRCODE = '22023';
  END IF;
  IF v_target.operations_config ->> 'departure_mode' NOT IN ('none', 'fixed', 'wave')
     OR v_target.operations_config ->> 'departure_change_policy' NOT IN ('preserve', 'clear', 'reassign') THEN
    RAISE EXCEPTION 'Target ticket operations are not configured' USING ERRCODE = '22023';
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
    'CHANGE_TICKET', 'NO_MOVEMENT', 'PENDING', p_reason, p_actor_id,
    p_request_hash, v_before
  ) RETURNING id INTO v_command_row_id;

  v_preserved_wave_index := v_registration.wave_index;

  UPDATE public.registrations
  SET ticket_id = v_target.id
  WHERE id = v_registration.id;

  IF v_target.operations_config ->> 'departure_change_policy' = 'clear'
     OR v_target.operations_config ->> 'departure_mode' = 'none' THEN
    UPDATE public.registrations
    SET start_time = NULL,
        wave_index = NULL,
        wave_capacity = NULL,
        wave_position = NULL,
        auto_assigned = NULL,
        preferred_window_start = NULL,
        preferred_window_end = NULL,
        latest_allowed_time = NULL,
        assignment_constraint_breached = false
    WHERE id = v_registration.id;
  ELSIF v_target.operations_config ->> 'departure_mode' = 'wave'
        AND v_target.operations_config ->> 'departure_change_policy' IN ('preserve', 'reassign') THEN
    UPDATE public.registrations
    SET start_time = NULL,
        wave_index = NULL,
        wave_capacity = NULL,
        wave_position = NULL,
        auto_assigned = true,
        assignment_constraint_breached = false
    WHERE id = v_registration.id;

    IF v_target.operations_config ->> 'departure_change_policy' = 'preserve'
       AND v_preserved_wave_index IS NOT NULL THEN
      PERFORM public.assign_selected_wave_to_registration(
        p_event_id,
        p_registration_id,
        v_preserved_wave_index
      );
    ELSE
      SELECT group_row.anchor_wave_index INTO v_anchor_wave_index
      FROM public.group_members membership
      JOIN public.groups group_row ON group_row.id = membership.group_id
      WHERE membership.profile_id = v_registration.user_id
        AND group_row.anchor_event_id = p_event_id
        AND group_row.anchor_wave_index IS NOT NULL
      ORDER BY membership.joined_at DESC
      LIMIT 1;

      IF v_anchor_wave_index IS NOT NULL THEN
        PERFORM public.sync_registration_to_group_anchor(
          p_event_id,
          p_registration_id,
          v_anchor_wave_index
        );
      ELSE
        PERFORM public.assign_first_available_ticket_wave(p_event_id, p_registration_id);
      END IF;
    END IF;
  ELSIF v_target.operations_config ->> 'departure_mode' = 'fixed' THEN
    BEGIN
      v_fixed_start_time := (v_target.operations_config ->> 'fixed_start_time')::timestamptz;
    EXCEPTION WHEN invalid_datetime_format THEN
      v_fixed_start_time := NULL;
    END;
    IF v_fixed_start_time IS NULL THEN
      RAISE EXCEPTION 'Target ticket fixed_start_time is not configured' USING ERRCODE = '22023';
    END IF;
    UPDATE public.registrations
    SET start_time = v_fixed_start_time,
        wave_index = NULL,
        wave_capacity = NULL,
        wave_position = NULL,
        auto_assigned = false,
        assignment_constraint_breached = false
    WHERE id = v_registration.id;
  END IF;

  -- Le dossard et le format suivent le billet cible (plage unique par evenement).
  IF v_target.race_format IN ('open', 'ranked')
     AND v_target.race_format IS DISTINCT FROM v_registration.race_format THEN
    SELECT event.capacity, event.ranked_bib_capacity INTO v_event
    FROM public.events event
    WHERE event.id = p_event_id;
    IF v_event.capacity IS NULL OR v_event.ranked_bib_capacity IS NULL
       OR v_event.ranked_bib_capacity > v_event.capacity THEN
      RAISE EXCEPTION 'Event bib capacities are not configured' USING ERRCODE = '22023';
    END IF;
    IF v_target.race_format = 'ranked' THEN
      v_min_bib := 1;
      v_max_bib := v_event.ranked_bib_capacity;
    ELSE
      v_min_bib := v_event.ranked_bib_capacity + 1;
      v_max_bib := v_event.capacity;
    END IF;
    PERFORM public.transfer_bib_number(
      p_registration_id, p_event_id, v_target.race_format, v_min_bib, v_max_bib
    );
  END IF;

  UPDATE public.event_waves wave
  SET assigned_count = (
        SELECT count(*)::integer
        FROM public.registrations registration
        WHERE registration.ticket_id = wave.ticket_id
          AND registration.event_id = wave.event_id
          AND registration.wave_index = wave.wave_index
      ),
      updated_at = now()
  WHERE wave.ticket_id IN (v_registration.ticket_id, v_target.id);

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
  SET status = 'SUCCEEDED',
      after_snapshot = v_after,
      completed_at = now()
  WHERE id = v_command_row_id;

  RETURN jsonb_build_object(
    'commandId', p_command_id,
    'status', 'SUCCEEDED',
    'registrationId', p_registration_id,
    'ticketId', (v_after ->> 'ticket_id')::uuid
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_confirm_ticket_change(uuid, uuid, uuid, uuid, uuid, text, text, uuid, uuid, integer, timestamptz, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_confirm_ticket_change(uuid, uuid, uuid, uuid, uuid, text, text, uuid, uuid, integer, timestamptz, text) TO service_role;
