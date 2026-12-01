-- Une commande n'a pas d'événement : elle est insérée avant ses inscriptions et sans organization_id.
-- Elle hérite de l'organisation de sa première inscription (elle-même héritée de l'événement,
-- voir 20261201140000). Sans cela les commandes récentes restent hors de toute organisation.

CREATE OR REPLACE FUNCTION public.set_order_organization_from_registration()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.order_id IS NOT NULL AND NEW.organization_id IS NOT NULL THEN
    UPDATE public.orders
    SET organization_id = NEW.organization_id
    WHERE id = NEW.order_id AND organization_id IS NULL;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS registrations_set_order_organization_trigger ON public.registrations;
CREATE TRIGGER registrations_set_order_organization_trigger
  AFTER INSERT ON public.registrations
  FOR EACH ROW EXECUTE FUNCTION public.set_order_organization_from_registration();

UPDATE public.orders o
SET organization_id = r.organization_id
FROM (
  SELECT DISTINCT ON (order_id) order_id, organization_id
  FROM public.registrations
  WHERE order_id IS NOT NULL AND organization_id IS NOT NULL
) r
WHERE o.id = r.order_id AND o.organization_id IS NULL;

-- Rollback :
-- DROP TRIGGER IF EXISTS registrations_set_order_organization_trigger ON public.registrations;
-- DROP FUNCTION IF EXISTS public.set_order_organization_from_registration();
