# FDR-0024 - Rappel par email demandé depuis le tunnel d'inscription

- **Statut** : Proposed. Revue juridique requise avant la production (`docs/guides/legal.md`).
- **Date** : 2026-11-28
- **Références** : [FDR-0007](./FDR-0007-email-distribution-and-preferences.md) (consentement marketing), [implementation-guide-email.md](../guides/implementation-guide-email.md)

## Décision

Un visiteur qui quitte le tunnel sans payer n'est jamais relancé à son insu. Il peut **demander** un rappel : un lien discret sous le récapitulatif ouvre un champ email et une phrase de consentement. Une demande envoie **un seul email**, environ 2 heures plus tard (le cron quotidien `/api/cron/reminders` l'envoie à son prochain passage).

| Sujet | Règle |
|---|---|
| Base légale | Le visiteur demande l'email : c'est un service, pas de la prospection. Aucun abonnement à une liste, rien dans `list_subscriptions`. La phrase affichée est stockée avec la demande (`consent_text`, `consented_at`). |
| Un seul email | Clé unique `(email, event_id)` : une seconde demande pour le même événement est ignorée en silence (la réponse ne révèle pas si l'adresse était connue). Cela borne aussi l'abus : n'importe qui ne peut déclencher qu'un email par adresse et par événement. |
| Pas d'envoi inutile | Ignorée si l'adresse a une inscription non annulée sur l'événement, si l'événement n'est plus ouvert, ou si l'adresse est dans `email_suppressions`. |
| Conservation | 30 jours (`REMINDER_RETENTION_DAYS`), purge par le cron. La ligne survit à l'envoi pour que la clé unique empêche un second envoi. |
| Transport | Resend (transactionnel), pas SES. Pas de lien de désinscription : rien ne suit. |
| Lien de reprise | `/events/{slug}/register?ticket={id}` ; le brouillon local (même navigateur) restaure le reste. |

## Ce qui n'est pas fait, volontairement

- Aucune capture d'email à la frappe dans le formulaire de connexion : ce serait de la collecte sans consentement.
- Pas de séquence de relances. Un second email serait de la prospection.
- Le flux existant `sendAbandonedCheckoutReminders` (commandes `pending` de comptes) est inchangé.

## Code

`src/lib/checkout/reminder.ts` (règles pures), `src/app/api/checkout/reminder/route.ts`, `src/lib/email/checkoutReminders.ts` (cron), `src/emails/CheckoutReminderEmail.tsx`, `src/components/registration/CheckoutReminderCapture.tsx`, migration `supabase/migrations/20261128120000_checkout_reminders.sql` (à appliquer avant le déploiement du code ; appliquée en dev le 2026-11-28).

## Reste à faire

- Revue d'avocat de la phrase de consentement.
- Ajouter `/api/checkout/reminder` et `/api/checkout/hold` à la règle Vercel Firewall (voir `docs/security/rate-limiting.md`).
