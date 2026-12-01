-- Les inscriptions créées après le 2026-12-01 06:10 UTC n'ont pas d'organization_id :
-- aucun défaut ni trigger ne le pose, et les routes d'insertion ne l'écrivent pas.
-- Les routes admin (annuler, rembourser, renvoyer le billet) répondent alors
-- "Inscription inaccessible" (registrationBelongsToOrganization).
-- L'événement est la frontière du tenant : la ligne en hérite à l'insertion.

CREATE OR REPLACE FUNCTION public.set_registration_organization_from_event()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.organization_id IS NULL THEN
    SELECT organization_id INTO NEW.organization_id
    FROM public.events WHERE id = NEW.event_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS registrations_set_organization_trigger ON public.registrations;
CREATE TRIGGER registrations_set_organization_trigger
  BEFORE INSERT ON public.registrations
  FOR EACH ROW EXECUTE FUNCTION public.set_registration_organization_from_event();

-- Rattrapage des lignes déjà créées sans organisation.
UPDATE public.registrations registration
SET organization_id = event.organization_id
FROM public.events event
WHERE registration.event_id = event.id
  AND registration.organization_id IS NULL;

UPDATE public.orders o
SET organization_id = r.organization_id
FROM (
  SELECT DISTINCT ON (order_id) order_id, organization_id
  FROM public.registrations
  WHERE order_id IS NOT NULL AND organization_id IS NOT NULL
) r
WHERE o.id = r.order_id AND o.organization_id IS NULL;

-- Rollback :
-- DROP TRIGGER IF EXISTS registrations_set_organization_trigger ON public.registrations;
-- DROP FUNCTION IF EXISTS public.set_registration_organization_from_event();
