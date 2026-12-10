# ADR-0008 - Accès direct à la base refusé par défaut, contrôle de sécurité avant chaque commit

- Statut: Proposed (migration écrite, à appliquer à la main)
- Date: 2026-12-10
- Décideurs: Florian Palvadeau
- Référence(s): rapport de pentest du 2026-12-10 (hors dépôt), migration `supabase/migrations/20261210100000_security_lockdown_pentest.sql`, [FDR-0009](../fdr/FDR-0009-maintainability-refactor.md), [data-and-rls.md](../security/data-and-rls.md)

## Contexte

Un pentest externe du 2026-12-10 a trouvé 14 failles. Les plus graves ne passaient pas par le code de l'application, mais par l'API PostgREST de Supabase, appelée directement avec la clé anon (publique par nature) ou avec la session d'un compte gratuit :

- une fonction `SECURITY DEFINER` exécutable par anon renvoyait 476 inscriptions, avec emails et jetons QR (CAND-11) ;
- des vues sans `security_invoker` exposaient la liste des abonnés et leurs préférences (CAND-01, CAND-03) ;
- les codes promo, leurs usages et la fonction d'incrément étaient ouverts à tous (CAND-02, CAND-07) ;
- un trigger `SECURITY DEFINER` écrivait avant le contrôle RLS : un compte gratuit modifiait le consentement de n'importe quel utilisateur (CAND-10) ;
- le bucket des documents d'inscription, qui peut contenir des pièces médicales, était lisible par tout compte (CAND-12), et le bucket des QR était listable (CAND-13).

L'audit du code fait pendant la remédiation a ajouté une faille critique non rapportée : tout compte connecté pouvait passer son propre `profiles.role` à `admin`, ce qui ouvre tout le back-office.

Le constat commun : Supabase accorde par défaut tous les droits à `anon` et `authenticated` sur le schéma `public`, et chaque nouvelle table, vue ou fonction héritait de ces droits. La sécurité reposait sur des politiques RLS écrites une par une, sans contrôle de l'ensemble. Or l'application n'a pas besoin de cette ouverture : le navigateur n'interroge aucune table, et toutes les fonctions RPC sont appelées par le serveur avec le `service_role`, après son propre contrôle d'accès.

## Décision

1. **Fonctions** : `EXECUTE` retiré à `public`, `anon` et `authenticated` sur toutes les fonctions du schéma `public`, accordé au seul `service_role`. Exception : les fonctions appelées par une politique RLS (`is_group_member`). Les privilèges par défaut du schéma suivent la même règle pour les fonctions futures.
2. **Tables** : aucune écriture, `TRUNCATE`, `TRIGGER` ni `REFERENCES` pour `anon` ; pas de `TRUNCATE` (il ignore RLS) pour `authenticated`. Les lectures restent bornées par RLS. Les écritures restantes de la session utilisateur sont limitées par colonne quand c'est possible (`profiles` : seule `marketing_opt_in`).
3. **Vues** : toujours `security_invoker = true`, jamais lisibles par `anon`.
4. **Colonnes de privilège** : `profiles.role` ne change que par le serveur, garanti par le trigger `guard_profile_role` en plus des droits de colonne.
5. **Triggers `SECURITY DEFINER`** : ils vérifient eux-mêmes l'identité de l'appelant avant d'écrire.
6. **Storage** : aucune politique `SELECT` sur un bucket public (les URL publiques fonctionnent sans, la politique ne sert qu'à lister). Les buckets privés sont limités au dossier `auth.uid()`. Tous les dépôts passent par le serveur.
7. **En-têtes HTTP** : `frame-ancestors 'self'`, `base-uri 'self'`, `object-src 'none'`, `nosniff`, `Referrer-Policy`, HSTS sur toutes les réponses (`src/lib/security/securityHeaders.ts`). `script-src` n'est pas imposé : GTM, Meta, Stripe et Google changent leurs hôtes sans prévenir. La page `/auth/callback/popup`, seule à recopier une donnée externe, a sa propre CSP stricte avec hash.
8. **Contrôle en continu** :
   - un hook `pre-commit` (`.githooks/pre-commit`, activé par `npm install`) lance `scripts/security/check-diff.mjs` sur le diff indexé et refuse le commit sur une erreur ;
   - la skill `.claude/skills/security-gate` guide la revue d'un agent ou d'un humain ;
   - `supabase/tests/security_invariants.sql` vérifie l'état réel de la base (zéro ligne attendue) après chaque migration ;
   - `scripts/security/pentest-regression.mjs` rejoue en boîte noire les requêtes du pentest contre un déploiement, directement ou à travers le proxy Caido.

## Alternatives considérées

- **Corriger seulement les 14 constats** : laisse ouvertes toutes les fonctions et vues non testées par le pentesteur (le rôle `admin` en est la preuve). Écarté.
- **Révoquer aussi toutes les lectures de `authenticated`** : plusieurs routes lisent encore avec la session (inscriptions du compte, préférences, notes). Les basculer sur le `service_role` demande une revue route par route. Reporté : RLS couvre ces lectures aujourd'hui.
- **CSP complète en mode bloquant** : casserait le suivi publicitaire et le paiement au premier changement d'hôte d'un tiers. Écarté au profit des directives sans risque.
- **Outil d'analyse statique externe (Semgrep, CodeQL)** : pas de CI dans le dépôt à cette date. Le script maison ne dépend de rien et vise les classes de faille réellement trouvées. À compléter quand une CI existera.

## Conséquences positives

- Une nouvelle table, vue ou fonction n'est plus exposée tant qu'on ne l'a pas décidé.
- Les failles du pentest ont chacune un test de régression : test unitaire, invariant SQL ou sonde boîte noire.
- Le contrôle avant commit attrape les motifs connus sans relecture humaine.

## Conséquences négatives / risques

- Une future fonctionnalité qui appellerait une RPC depuis le navigateur devra l'accorder explicitement (et le hook le signalera). C'est voulu.
- Si une route lit ou écrit avec la session sur une table dont on a retiré le droit, elle échoue. Les écritures de session recensées le 2026-12-10 (`list_subscriptions`, `notification_preferences`, `bootcamp_registrations`, `event_ratings`, écritures admin sur `bootcamps`, `distribution_lists`, `site_promotions`) gardent leurs droits ; seule `profiles` est restreinte à `marketing_opt_in`.
- Le hook ne voit que les motifs connus : il ne remplace pas la revue.

## Plan d'implémentation

1. Relire la migration, l'appliquer à la main sur le projet de dev.
2. Exécuter `supabase/tests/security_invariants.sql` sur dev (zéro ligne attendue), tester les parcours : inscription payante et gratuite, compte, préférences email, désinscription, admin, check-in.
3. Appliquer en production, relancer les invariants, puis `npm run security:probe` contre le site.

## Plan de rollback

Chaque bloc de la migration est indépendant. Rétablir seulement l'élément fautif : `grant execute on function public.<nom>(<arguments>) to authenticated;` pour une fonction, ou recréer la politique supprimée à partir de l'export `pg_policies` du 2026-12-10. Ne jamais rouvrir `profiles.role` ni les vues à `anon`.
