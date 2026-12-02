# ADR-0007 - Emails transactionnels via Amazon SES, sortie de Resend

- Statut: Accepted
- Date: 2026-12-01
- Décideurs: Florian Palvadeau
- Référence(s): [ADR-0003](./ADR-0003-resend-transactional-email.md) (supersédé), [ADR-0006](./ADR-0006-marketing-email-ses-supabase-audience.md)

## Contexte

Un pic d'inscriptions a épuisé le quota gratuit de Resend : les billets, confirmations et reçus ne partaient plus. Débloquer la situation demandait un abonnement payant (20 € par mois), disproportionné face au coût de SES (environ 0,10 $ pour 1000 mails) déjà utilisé pour le marketing.

## Décision

1. **Tous les emails transactionnels passent par Amazon SES** via `sendTransactionalEmail()` (`src/lib/email/transport/transactional.ts`). Pas de repli sur Resend : un seul fournisseur, pas de chemin non testé.
2. **Contrat de retour conservé** : `{ data: { id }, error: null }` ou `{ data: null, error: { name, message } }`, jamais d'exception pour une erreur attendue. Les appelants (webhook Stripe, création d'inscription, rappels de paiement) restent inchangés.
3. **Pièces jointes et en-têtes** : SES v2 `Simple` les gère (autorisation parentale, pièce du formulaire de support, `List-Unsubscribe`). Aucune dépendance MIME ajoutée.
4. **Reprise sur erreur transitoire** : trois tentatives (300 ms puis 1200 ms) pour absorber un pic. Une erreur permanente (`MessageRejected`, identité non vérifiée) n'est jamais rejouée.
5. **Pas de filtre de suppression marketing** : un désinscrit marketing reçoit son billet et son reçu.
6. **Configuration** : `AWS_REGION` et identifiants AWS (déjà posés pour le marketing). `SES_CONFIGURATION_SET_TRANSACTIONAL` est facultatif : un Configuration Set dédié isole les métriques et branche les bounces sur le webhook SNS existant. L'expéditeur reste `no-reply@overbound-race.com` : le domaine `overbound-race.com` doit être une identité SES vérifiée (DKIM) dans la région configurée.

## Conséquences

- **Positives** : plus de plafond mensuel, un seul fournisseur d'envoi, coût de l'ordre de quelques centimes par mois.
- **Négatives** : le domaine racine porte maintenant la réputation du transactionnel ; une identité non vérifiée fait échouer tous les envois (vérifier avant tout déploiement). Le quota SES (50 000 par jour, 14 par seconde) borne un pic.
- **Contraction faite dans le même changement** : transport marketing Resend, `resendAudiences.ts` (contacts, segments, topics), drapeaux `MARKETING_TRANSPORT` et `EMAIL_CONTACTS_SYNC`, dépendance `resend` supprimés. Les gardes `RESEND_API_KEY` des envois (digest admin, rappels, ouverture d'inscriptions, bénévoles) testent maintenant `AWS_REGION`.

## Plan de rollback

Revert du commit. Il n'y a pas de bascule par variable d'environnement, par choix : un seul chemin d'envoi, testé.
