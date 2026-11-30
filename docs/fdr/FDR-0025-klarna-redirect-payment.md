# FDR-0025 - Paiement Klarna (méthode avec redirection) dans le tunnel

- **Statut** : Accepted. Klarna activé en live dans Stripe et `NEXT_PUBLIC_KLARNA_ENABLED=true` posée dans Vercel (2026-11-30). Texte des CGV et de la politique de confidentialité mis à jour sans relecture d'avocat (décision du propriétaire).
- **Date** : 2026-11-30
- **Références** : [FDR-0024](./FDR-0024-checkout-reminder-email.md), `docs/guides/legal.md`, CGV art. 6

## Décision

Le tunnel propose Klarna à côté de la carte (Apple Pay et Google Pay passent par la carte). PayPal n'est pas proposé.

| Sujet | Règle |
|---|---|
| Interrupteur | `src/lib/stripe/paymentMethods.ts`. Klarna n'est demandé à Stripe que si `NEXT_PUBLIC_KLARNA_ENABLED=true`, pour le formulaire et pour le PaymentIntent. Un moyen non activé dans le compte Stripe fait échouer la création du PaymentIntent, donc tous les paiements : activer Stripe d'abord, la variable ensuite. |
| Redirection | Klarna sort de la page puis revient. Les inscriptions ne se créent que par `POST /api/registrations/create` (le webhook Stripe ne crée rien), donc la requête d'inscription est gardée dans `sessionStorage` (`src/lib/checkout/pendingPayment.ts`) avant la confirmation et reprise au retour (`useCheckoutSubmission`). |
| Retours | `redirect_status` : `succeeded` reprend l'inscription ; `failed` explique qu'aucun montant n'est prélevé ; `processing` demande de ne pas payer deux fois ; une commande introuvable dans l'onglet donne la référence du paiement à envoyer au support. Une reprise déjà lancée ne repart pas si la page se remonte. |
| Reçu | `paymentMethodLabel` lit le débit réel (Klarna, Link, carte, Apple Pay, Google Pay), pas `payment_method_types[0]`. |
| Textes | CGV art. 6 : Klarna, Apple Pay, Google Pay ; Overbound est réglé en totalité à la commande, les échéances relèvent de la relation acheteur / Klarna, les remboursements passent par Klarna. `CGV_VERSION` passée à `2026-11-30`. Politique de confidentialité : Klarna Bank AB (Suède) destinataire des données du paiement. |

## Vérification

`e2e/stripe-payment-methods.spec.ts` : Klarna payé (bac à sable Klarna, inscription unique, débit de type `klarna`), Klarna fermé, retours refusé / en cours / inconnu, cartes 3-D Secure réussie et échouée, cartes refusées. À rejouer avec `--workers=1` (un seul compte acheteur). Non simulables : Apple Pay, Google Pay, Link.

## Reste ouvert

- Les billets vendus avant le 2026-11-30 restent soumis à la version `2026-11-03` des CGV.
- Une revue juridique des nouveaux textes reste recommandée (clause Klarna, transfert de données).
