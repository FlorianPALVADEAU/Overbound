# Confirmation `NO_MOVEMENT` : état du contrat

Mis à jour le 2026-12-08. Le gap décrit dans la version précédente est comblé : les deux confirmations sans mouvement financier sont implémentées.

## État

| Opération | Route | RPC | Migration |
|---|---|---|---|
| Changement de billet | `POST /api/admin/events/:eventId/participants/:registrationId/change-ticket/confirm` | `admin_confirm_ticket_change` | `20260919160109_admin_operation_commands.sql`, redéfinie par `20260920172444_ticket_scoped_event_waves.sql` |
| Changement de SAS | `POST /api/admin/events/:eventId/participants/:registrationId/change-wave/confirm` | `admin_confirm_wave_change` | `20261208120000_admin_confirm_wave_change.sql` (écrite, **à appliquer manuellement après relecture, avant le déploiement du code**) |

## Contrat respecté

1. Registre append-only `admin_operation_commands` : `organization_id`, `event_id`, `registration_id`, `command_id`, `operation_kind` (`CHANGE_TICKET` ou `CHANGE_WAVE`), variante, motif, acteur, `request_hash`, statut, timestamps.
2. Contrainte unique `(organization_id, command_id)`. Un même `command_id` avec un autre payload est refusé (23505). Un rejeu identique renvoie le résultat enregistré.
3. Mutation métier et audit dans la même transaction de la RPC.
4. RLS activée, `EXECUTE` et écritures réservés à `service_role`.
5. Snapshots `before_snapshot` et `after_snapshot` (billet, SAS, position, capacité, heure de départ).
6. Revalidation serveur avant écriture : état attendu (40001 si l'inscription a changé depuis l'aperçu), capacité, SAS fermée, ancre de groupe, mode de départ du billet, cutoff J-1.

## Limites connues

- Le cutoff J-1 est vérifié dans la route, pas dans la RPC. Un rejeu d'une commande déjà réussie après J-1 reçoit un 422 au lieu du résultat enregistré.
- Le statut `FAILED` n'est jamais persisté : une erreur annule la transaction, donc la ligne `PENDING` aussi.
- Seule la variante `NO_MOVEMENT` existe. Les variantes avec mouvement financier restent hors périmètre (422).
- La RPC `admin_confirm_wave_change` n'a pas encore été exécutée contre la base cible : la tester sur la base de dev, dans une transaction annulée, avant la production.

Le module `src/lib/admin/noMovementConfirmation.ts` contient le garde-fou pur (motif, expiration, version, cutoff). Il ne persiste rien.
