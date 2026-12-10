# CLAUDE.md

Site événementiel public complet pour **Overbound** (course à obstacles ; 1re édition tenue le 12 septembre 2026, 2e édition le 24 avril 2027) : catalogue d'événements/courses, inscription multi-étapes avec paiement Stripe, gestion de groupes entreprise avec ancrage de vague, programme ambassadeur, back-office admin, check-in bénévoles le jour J, système d'emails RGPD à 4 phases, blog, bootcamps, volontariat.

Il n'y a pas de module CRM partenariats fonctionnel dans le code — seulement une page marketing statique de logos sponsors (`src/datas/Partners.ts`). Les documents `docs/product/vision.md` et `docs/architecture/overview.md` décrivent encore une cible "CRM léger partenariats" avec architecture hexagonale stricte qui n'a jamais été implémentée : ne t'y fie pas pour comprendre le produit réel, réfère-toi à ce fichier et à [ADR-0004](docs/adr/ADR-0004-architecture-reality-vs-hexagonal-theory.md).

Un audit complet du code (architecture, sécurité, RGPD, logique métier, tests, funnel) a été fait le 2026-09-15 : voir [docs/audit/AUDIT-2026-09-15-full-codebase-review.md](docs/audit/AUDIT-2026-09-15-full-codebase-review.md) pour le détail et [FDR-0009](docs/fdr/FDR-0009-maintainability-refactor.md) pour le plan de refactoring priorisé qui en découle. Lire FDR-0009 avant toute tâche de refactoring transverse.

## Comportement attendu

- Si le contexte est insuffisant, demande les informations manquantes plutôt que de fabriquer une réponse.
- Ne valide pas une mauvaise approche pour faire plaisir — sois direct et donne les raisons.
- Préfère un refus motivé à une action approximative.
- **Génération d'email HTML** : lire `docs/guides/email-conventions.md` **avant** de produire le moindre code. Ce fichier est la source de vérité pour le design, la structure et le contenu. Tous les emails (transactionnels et marketing) sont envoyés via **Amazon SES** (voir [ADR-0006](docs/adr/ADR-0006-marketing-email-ses-supabase-audience.md) et [ADR-0007](docs/adr/ADR-0007-transactional-email-ses.md)). Le footer `{{{RESEND_UNSUBSCRIBE_URL}}}` du guide est obsolète : un mail marketing porte le lien généré par `generateMarketingUnsubscribeUrl`.
- **UI du site (pages, composants visuels)** : lire `docs/design/design-system.md` **avant** d'écrire ou de modifier le moindre composant visuel. N'utiliser que les tokens de `src/app/globals.css` et les primitives de `src/components/ds/` (`Section`, `Container`, `SectionHeader`, `Eyebrow`, `StatRow`, `Pill`) ainsi que les variants `Button`/`Card`. Interdits : hex en classe, `text-gray-*`/`neutral`/`zinc`, `font-black`, `tracking-[…]`, `text-[Npx]`, `dark:`, `max-w-6xl`. `npm run lint:design` bloque toute nouvelle violation. Référence visuelle : route `/design`.

- **Sécurité** : avant tout commit, et pour toute modification d'une route API, de l'authentification, du paiement, d'une migration Supabase ou d'une redirection, suivre la skill `security-gate` (`.claude/skills/security-gate/SKILL.md`). Le hook `pre-commit` refuse les motifs dangereux connus ; ne jamais le contourner (`--no-verify`). Règles de base : [ADR-0008](docs/adr/ADR-0008-deny-by-default-database-access.md). Les rapports de pentest restent dans `TEMP/`, jamais dans git.

- **Typographie** : jamais de tiret demi-cadratin (U+2013) dans les textes du site, des e-mails ou des docs (il trahit un texte écrit par une IA). Plages : "8 à 10 km" ; incises : virgule ou deux-points. `src/lib/noEnDash.test.ts` fait échouer le build.

## Stack

- Next.js App Router, TypeScript strict
- Tailwind v4 + shadcn/ui, design system maison (`src/components/ds`, tokens dans `globals.css`)
- Supabase (auth, DB, RLS, storage)
- Amazon SES (email transactionnel et marketing), OpenAI (IA via port interchangeable)

## Architecture

- Réalité actuelle : organisation par `src/lib/{domain}` avec logique métier, helpers de requête et appels Supabase parfois colocalisés.
- Cible théorique : séparation hexagonale stricte (`domain/`, `application/`, `infrastructure/`, `presentation/`) décrite dans [ADR-0004](docs/adr/ADR-0004-architecture-reality-vs-hexagonal-theory.md).

Pas d'accès DB direct depuis l'UI ou les routes quand une alternative centralisée existe. Les use-cases et helpers de domaine restent dans `src/lib/` jusqu'à refactoring explicite.

## Conventions

- Pas de `any`, Zod aux frontières d'entrée, nommage orienté métier
- Pas de logique métier dans les composants UI
- Une responsabilité principale par module

## Tests

TDD sur domaine et use-cases. Chaque use-case : au moins un test succès + un test échec. Un bug reproduit = un test.

## Definition of Done

- Tests pertinents ajoutés et passants
- Séparation des couches respectée
- ADR si décision technique structurante, FDR si décision fonctionnelle structurante

## Domaines métier clés

| Domaine | Summary | Fichiers clés |
|---------|---------|--------------|
| **Wave Assignment** | 24 vagues OPEN (12h00-15h50, toutes les 10 min) vs départ unique RANKED (8h00). Format detection via noms ticket/race. | src/lib/openSas.ts, src/lib/slotAssignment.ts, src/app/api/registrations/create/route.ts |
| **Group Membership** | Packs entreprise (captain + members) avec synchronisation d'ancre de vague. Anchor init via creator/member_join/admin. | src/lib/groups/*, migrations/20260416_groups.sql, migrations/20260512_groups_anchor_source.sql |
| **Ambassador Program** | Points (1pt OPEN, 2pts RANKED), saison continue (`ambassador_program_season`), paliers en base (8 en 2027), dossard bonus tous les 5 pts au-dessus de 30. Multi-promo codes, lien `/?ref=CODE`. | src/lib/ambassadors/*, src/lib/attribution/referral.ts, api/ambassadors/* |
| **Email System** | 4 phases : unsubscribe → distribution lists → granular prefs → admin interface. RLS strict. Audience marketing = Supabase (`resolveAudience`), envoi marketing = SES via `runCampaign`, transactionnel = SES via `sendTransactionalEmail`. | src/lib/email/*, api/admin/distribution-lists/* |
| **Registration State** | État parallèles : claim_status + approval_status + checked_in. Workflow complexe d'approbation. | src/types/Registration.ts, api/checkin/* |
| **Pricing & Tiers** | Prix dynamiques par tier (discount %), auto-activation. Promo codes (cumulative rules). | src/lib/pricing.ts, src/types/EventPriceTier.ts |

## Pièges courants

### Format detection
⚠️ **TOUJOURS** utiliser `isOpenFormatTicket(ticket, race)` au lieu de vérifier les IDs.
- Regex case-insensitive sur `ticket.name` ou `race.name`
- Dans SQL : `POSITION('open' IN LOWER(name)) > 0`
- **Jamais** faire confiance aux IDs seuls.

### Group anchor sync
⚠️ Quand un OPEN member rejoint un groupe **avec anchor**, ses OPEN registrations doivent être **forcées** vers la vague d'ancrage.
- Respecter la source d'init : `anchor_initialized_by` (creator / member_join / admin_manual)
- Transfer RANKED→OPEN doit **checker le groupe** avant d'assigner la vague
- Voir [critical-operations.md](docs/guides/critical-operations.md) pour dry-run

### Promo code cumulative
⚠️ `['LUOFF30', 'JUOFF50']` ne peuvent **PAS** être cumulés — exception implicite.
- Check logique dans [src/lib/registration.ts](src/lib/registration.ts#L50)
- Open ticket promos (suffix `OPENTICKET`) ont règles spéciales ; idem `RANKEDTICKET` pour un seul billet RANKED. Un code sans l'un de ces suffixes ne restreint aucun format.

### Wave counter maintenance
⚠️ Après chaque wave assignment/reassignment, **TOUJOURS** rafraîchir `event_waves.assigned_count`.
- Query : `SELECT COUNT() WHERE wave_index = X`
- Risk : wave_full checks invalides si counter out-of-sync

### Email preferences consistency
⚠️ Trigger PostgreSQL `sync_notification_prefs_to_lists` couple `notification_preferences` ↔ `list_subscriptions`.
- Jamais updater une table sans l'autre
- RLS strict : SELECT = auth.uid() OR is_admin()

### Consentement marketing
⚠️ Un abonnement sans `source` tracée (`legacy-unproven*` compris) ne reçoit aucun mail marketing : `resolveAudience` le filtre via `hasProvenConsent`.
- Nouveau compte = abonné à rien. Popup : seulement les listes promises (`selectPopupConsentLists`).
- Écrire `list_subscriptions` et `notification_preferences` ensemble, toujours avec une `source`.
- Segments d'envoi (inscrits, non-inscrits, bénévoles) : `resolveSegmentedAudience`. Un segment restreint, il ne crée pas de droit d'envoi.
- Décision du 2026-11-19 (propriétaire) : les lignes `legacy-unproven:popup*` restent envoyables, et tout acheteur (inscription non annulée) reçoit le marketing sans abonnement à une liste (`resolveBuyers` dans `audience.ts`). Une désinscription volontaire prime : ligne `subscribed = false` avec `unsubscribed_at` ou `subscribed_at` (`isExplicitOptOut`), `email_suppressions`, digest `never`. Risque assumé : l'exception client (CPCE L.34-5) exige information et opposition au checkout, non implémentées.
- Voir FDR-0007, amendement 2026-11-08.

### CGV : versionnage obligatoire
⚠️ **TOUTE modification de fond de `src/app/cgv/page.tsx` EXIGE de changer `CGV_VERSION` dans `src/constants/legalVersions.ts` (date ISO du jour), dans le même commit.**
- Cette version est figée dans les métadonnées du PaymentIntent puis copiée dans `orders.cgv_version` : c'est la **seule preuve** de la version des CGV acceptée par chaque acheteur. Oublier de la changer = commandes rattachées à tort à l'ancien texte.
- **Les billets déjà vendus restent soumis à la version qu'ils ont acceptée** : ne jamais appliquer rétroactivement un nouvel article (ex. art. 9.2, remboursement 80 % en cas de report) à une commande portant une `cgv_version` antérieure.
- La migration `supabase/migrations/20261027120000_orders_cgv_version.sql` **doit être appliquée AVANT de déployer** le code qui écrit `cgv_version`, sinon l'insert de commande échoue.
- Une coquille ou une mise en forme ne demande pas de nouvelle version. Un changement de droits, prix, frais, délais ou remboursements, oui.
- Toute modification de l'article 9 (report/annulation) passe par `docs/guides/legal.md` : revue d'avocat requise, voir `docs/legal/CGV-report-annulation-organisateur-2026-10.md`.

### Ambassador points awarded
⚠️ Points awarded via RPC `award_ambassador_points_for_order()` (aussi appelée par des triggers) — ne jamais insérer ni mettre à jour les agrégats directement.
- Seul `ambassador_sync_points()` écrit `ambassador_points_years` (recalcul depuis le ledger). `ambassador_points` (cumul à vie) est déprécié.
- Points par format : OPEN=1, RANKED=2 (`tickets.race_format`). Aucun point pour l'auto-parrainage, une commande à 0 € ou une inscription annulée.
- Remboursement ou annulation : triggers → `revoke_ambassador_points()` (événement marqué `revoked_at`, jamais supprimé).
- Paliers et règle des dossards bonus : tables `ambassador_reward_levels` / `ambassador_program_rules`, versionnées par `effective_year`. Ne plus rien coder en dur.
- Un code est ambassadeur s'il est dans `ambassadors.promotional_code_id` **ou** dans `ambassador_promotional_codes`. Toujours `AMBASSADOR_LINK_SELECT` + `isAmbassadorPromoRow` (`src/lib/orderPricing/mappers.ts`), jamais `ambassadors:ambassadors(id)` seul : un ambassadeur à plusieurs codes n'a ses codes supplémentaires que dans la seconde table.
- Plus d'année civile : `program_year` est la clé de **saison** (`ambassador_program_season`, lue via `loadCurrentSeason`). Ne jamais la dériver de la date. Les récompenses expirent à `ends_at` de la saison. Une commande créée avant `started_at` ne donne aucun point. Voir FDR-0006, amendements 2026-11-01 et 2026-11-02.

## Docs de référence

| Tâche | Docs |
|---|---|
| Feature métier | @docs/product/vision.md, @docs/fdr/README.md, @docs/quality/testing-strategy.md |
| Décision technique | @docs/architecture/overview.md, @docs/adr/README.md |
| Sécurité / RLS | @docs/security/data-and-rls.md |
| Standards de code | @docs/guidelines/engineering.md |
| Roadmap | @docs/roadmap/mvp-plan.md |
| **Wave Assignment** | @docs/fdr/FDR-0004-wave-assignment-open-vs-ranked.md + @docs/guides/implementation-guide-wave-assignment.md |
| **Groups & Anchor** | @docs/fdr/FDR-0005-group-membership-and-wave-anchoring.md + @docs/guides/implementation-guide-groups.md |
| **Ambassadors** | @docs/fdr/FDR-0006-ambassador-program-points-and-rewards.md + @docs/guides/implementation-guide-ambassador.md |
| **Email (système)** | @docs/fdr/FDR-0007-email-distribution-and-preferences.md + @docs/guides/implementation-guide-email.md |
| **UI / direction artistique** | @docs/design/design-system.md + @docs/adr/ADR-0005-design-system.md — **obligatoire avant toute UI** |
| **Email (génération HTML)** | @docs/guides/email-conventions.md — **obligatoire avant toute génération d'email** |
| **Critical Ops** | @docs/guides/critical-operations.md, @docs/guides/rpc-reference.md |
| **Legal / Juridique** | @docs/guides/legal.md |
| **Rate limiting** | @docs/security/rate-limiting.md (config Vercel Firewall, pas de code) |
| **Refactoring / dette technique** | @docs/fdr/FDR-0009-maintainability-refactor.md + @docs/audit/AUDIT-2026-09-15-full-codebase-review.md |
| **UX/UI accueil, page événement, funnel, Lucky Wheel global, responsive** | @docs/fdr/FDR-0015-homepage-evergreen-and-conversion-funnel.md — lire le §0 (guide de reprise) avant toute sous-tâche |

