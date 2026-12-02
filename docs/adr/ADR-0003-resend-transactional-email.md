# ADR-0003 - Resend for transactional outbound email

- Statut: Superseded par [ADR-0007](./ADR-0007-transactional-email-ses.md)
- Date: 2026-04-05

> **2026-10-29** : les envois **marketing** passent par Amazon SES, voir ADR-0006.
>
> **2026-12-01** : le transactionnel quitte aussi Resend pour Amazon SES, voir ADR-0007.

## Contexte

Besoin d'envoi simple d'emails transactionnels avec pièces jointes et intégration Next.js rapide.

## Décision

Utiliser Resend comme provider d'envoi pour le MVP.

## Conséquences

- Intégration rapide et claire.
- Dépendance à un provider externe (abstraction via port nécessaire).
