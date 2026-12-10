# Data Security and RLS

## Principes

- Isolation stricte des données par organization.
- RLS activée sur toutes les tables métier.
- Moindre privilège sur les rôles applicatifs.

## Données personnelles (minimales)

- Nom, email, téléphone professionnel, notes métier.
- Pas de collecte inutile.

## Règles opérationnelles

- Secrets uniquement via variables d'environnement.
- Journaliser les actions sensibles (envoi email, changement statut final).
- Vérifier l'identité avant toute action d'écriture.

## Accès refusé par défaut (ADR-0008, 2026-12-10)

- Le navigateur n'interroge aucune table : il passe par les routes `/api`, qui contrôlent l'identité puis lisent ou écrivent avec le `service_role`.
- Fonctions du schéma `public` : exécutables par le seul `service_role`. Exception : les fonctions appelées par une politique RLS (`is_group_member`).
- Vues : `security_invoker = true`, jamais lisibles par `anon`.
- `anon` n'écrit nulle part. `authenticated` n'a jamais `TRUNCATE`. `profiles.role` ne change que par le serveur (trigger `guard_profile_role`).
- Un trigger `SECURITY DEFINER` vérifie lui-même l'appelant avant d'écrire : il s'exécute avant RLS.
- Storage : pas de politique `SELECT` sur un bucket public. Bucket privé limité au dossier `auth.uid()`.

## Contrôles

- Avant chaque commit : hook `.githooks/pre-commit` (`scripts/security/check-diff.mjs`), skill `.claude/skills/security-gate`.
- Après chaque migration appliquée : `supabase/tests/security_invariants.sql`, zéro ligne attendue.
- Après chaque déploiement : `npm run security:probe` (rejoue les requêtes du pentest, Caido possible).
