# FDR-0007 - Email Distribution & Preferences (4-Phase System)

**Status**: Accepted — implementation evidence is local only (audit 2026-09-20)
**Date**: May 2026  
**References**: [implementation-guide-email.md](../guides/implementation-guide-email.md)

---

## Reprise / état vérifié localement — 2026-09-20

| Élément | Statut | Constat local / suite nécessaire |
|---|---|---|
| Désinscription, préférences et interfaces de listes | **fait localement** | Les routes et composants référencés ci-dessous existent dans le checkout, y compris les headers `List-Unsubscribe`. |
| Schéma des listes, abonnements et préférences | **partiel** | Le code utilise `distribution_lists`, `list_subscriptions` et `notification_preferences`, mais les migrations de création correspondantes ne sont pas présentes dans `supabase/migrations`. Retrouver/réconcilier l'historique distant avant toute évolution. |
| Segmentation par événement / organisation | **à faire** | La FDR ne définit pas de source de vérité tenant-aware. La liste virtuelle d'ouverture et les audiences Resend doivent être auditées dans l'environnement cible avant correction. |
| Pagination, recherche et export serveur | **à faire** | Le parcours admin historique charge un sous-ensemble local; le contrat `OperationsList` reste à appliquer. |
| Source de vérité Supabase / Resend | **à faire (live)** | Contrôler les audiences configurées, variables d'environnement et les contacts Supabase/Resend sans modifier les abonnements. |
| RLS et grants effectifs | **à faire (live)** | Aucun inventaire live ne permet d'affirmer que les policies décrites dans cette FDR sont celles de la base cible. |

Les exemples SQL de cette FDR restent une spécification historique; ils ne prouvent pas une migration appliquée.

## Amendement 2026-12-10 : double opt-in du popup

Constat (audit de sécurité) : `POST /api/promotions/popup-subscribe` abonnait n'importe quelle adresse tapée, sans preuve que son propriétaire la contrôle. Un tiers pouvait inscrire l'adresse d'une autre personne, avec une `source` qui passait `hasProvenConsent`.

| Sujet | Décision |
|---|---|
| Inscription | Le popup n'écrit plus rien dans `list_subscriptions`. Il envoie un email de confirmation (`PopupSubscribeConfirmationRequestEmail`) et répond 202. |
| Preuve | Lien `/newsletter/confirm/[token]`, jeton signé HMAC sans état (`popupConfirmationToken.ts`, valable 48 h, séparé des jetons de désinscription par un préfixe de domaine). Rien n'est stocké avant le clic. |
| Confirmation | Un bouton sur la page, qui appelle `POST /api/promotions/popup-confirm`. Jamais un GET : les scanners d'emails ouvrent les liens et ne doivent pas pouvoir inscrire. |
| Effet | `confirmPopupSubscription` écrit les trois listes du popup (`source = popup-<promotion>`), idempotent. L'email de bienvenue avec le code `WELCOME05` part à la première confirmation seulement. |
| Limite assumée | Les réponses 409 (compte existant, adresse déjà en base) existent toujours et révèlent si une adresse est connue. |

## Amendement 2026-12-01 (ADR-0007)

Resend est retiré du code : contacts, segments, topics et transport. La table de l'amendement du 2026-10-29 ci-dessous reste valable pour l'audience ; les lignes qui parlent de `EMAIL_CONTACTS_SYNC` et de `resendAudiences.ts` sont caduques, ces éléments n'existent plus.

## Amendement — 2026-10-29 (ADR-0006)

La décision « Supabase est le référentiel, Resend une projection » est maintenant appliquée dans le code, et l'envoi marketing quitte Resend pour Amazon SES. Voir [ADR-0006](../adr/ADR-0006-marketing-email-ses-supabase-audience.md).

| Élément | Statut | Détail |
|---|---|---|
| Audience lue depuis Supabase | **fait localement** | `resolveAudience()` (`src/lib/email/audience.ts`) : abonnés `list_subscriptions` + abonnés sans compte, moins `email_suppressions`, moins fréquence de digest incompatible, dédupliqué par email en minuscules. Les routes d'abonnement et de préférences n'écrasent plus la base avec les topics Resend. |
| Resend sans contacts | **fait localement** | `EMAIL_CONTACTS_SYNC=off` neutralise les appels contacts, segments et topics. Le fichier `resendAudiences.ts` reste jusqu'à la contraction. |
| Envoi marketing | **fait localement** | `runCampaign()` + transport SES (`MARKETING_TRANSPORT=ses`). Registre `marketing_sends`, échec fermé, reprise par clé de campagne. |
| Bounces et plaintes | **fait, vérifié** | Webhook SNS `/api/webhooks/ses`, table `email_suppressions` (migration appliquée). Une plainte désinscrit aussi. |
| Migration `marketing_sends` | **à appliquer** | Écrite, non appliquée. À appliquer avant le déploiement du code qui l'écrit. |
| Désinscrits Resend absents de Supabase | **à faire (données)** | 33 adresses désinscrites dans Resend étaient encore abonnées dans Supabase le 2026-10-29. À réconcilier avant le premier envoi SES. |
| Slugs de listes | **à faire** | Écart entre base et code : `volunteers-recruitment` / `volunteers-opportunities`, `partners-offers` / `partner-offers`. |
| Segmentation par événement, pagination, export serveur | **à faire** | Inchangé par rapport au tableau ci-dessus. |

Le trigger `sync_notification_prefs_to_lists` reste la seule passerelle entre `notification_preferences` et `list_subscriptions` : le code applicatif n'écrit pas l'un sans l'autre.

## Amendement 2026-11-08 : consentement prouvé, re-consentement, segments d'envoi

Migration : `supabase/migrations/20261115100000_marketing_consent_provenance.sql` (écrite, **à appliquer manuellement après relecture et après `20261114100000_profile_split_name.sql`**, qu'elle reprend pour la fonction de fusion ; testée dans une transaction annulée sur la base de dev). Le code échoue fermé, l'ordre migration / déploiement est libre.

Constat (base live, 2026-11-08) : un compte était abonné aux annonces et aux alertes de prix dès sa création, sans case à cocher (797 comptes sur 804). Le popup abonnait l'adresse à toutes les listes sur la seule phrase « emails marketing ». 2110 abonnements actifs n'avaient aucune `source`. `distribution_lists.default_subscribed` n'était lu par rien.

| Sujet | Décision |
|---|---|
| Défaut à la création | Opt-in. `create_notification_preferences_for_new_user` met tout à `false`. Une case pré-cochée ou un défaut à `true` n'est pas un consentement (RGPD art. 4 et 7). `default_subscribed` reste sans effet et ne doit plus être présenté comme un réglage. |
| Preuve | Toute ligne abonnée porte une `source` (`signup`, `preferences`, `preferences_page`, `popup-*`, `admin`, `reconsent`). `hasProvenConsent` (`src/lib/email/consent.ts`) refuse une source vide ou `legacy-unproven*`. `resolveAudience` n'envoie qu'à des consentements tracés. |
| Rétrogradation | Les lignes abonnées sans source passent à `legacy-unproven`. Les abonnements « offres partenaires » et « recrutement bénévoles » issus du popup passent à `legacy-unproven:popup-*` : finalité distincte, non couverte par « emails marketing ». |
| Popup | N'abonne qu'à `events-announcements`, `price-alerts`, `news-blog` (`selectPopupConsentLists`), phrase mise à jour. Partenaires et bénévoles demandent leur propre opt-in. |
| Re-consentement | `resolveReconsentAudience` cible les adresses encore abonnées sur une ligne non tracée. Le mail `ReconsentEmail` mène à `/consent/[token]` (jeton signé, `purpose: 'reconsent'`, un jeton de désinscription est refusé). Rien n'est pré-coché sauf un consentement tracé. La réponse réécrit les lignes (`source = reconsent`) et `notification_preferences`. Envoi : `POST /api/admin/emails/reconsent` (`dry_run`, `self`, `all` avec jeton de dry-run). Sans réponse, la personne ne reçoit plus rien. |
| Désinscription par préférences | Le trigger `sync_notification_prefs_to_lists` fait un UPDATE puis un INSERT. L'ancien `INSERT ... ON CONFLICT` passait par le trigger de fusion, qui fait un OU des drapeaux `subscribed` et ne pouvait donc jamais désabonner une ligne existante. |
| Segments | `resolveSegmentedAudience` : les listes décident qui a consenti, un segment restreint (`all`, `registered`, `not_registered`, `volunteers`), éventuellement à un événement. Inscrits = participants d'inscriptions non annulées. Bénévoles = candidatures `volunteer_applications`. Un segment ne crée jamais un droit d'envoi. |
| Admin | Le composer place l'audience en premier et affiche le total réel (`POST /api/admin/distribution-lists/audience`), pas la somme des listes. |

Limites assumées : un acheteur sans consentement tracé n'est pas contacté en marketing (l'exception « client » du CPCE L.34-5 n'est pas implémentée ; elle demande l'information et l'opposition au checkout). Les infos opérationnelles à un inscrit restent du transactionnel (Resend). Après la date limite choisie pour le re-consentement, désabonner les lignes `legacy-unproven` restantes. Validation juridique requise (`docs/guides/legal.md`).

## Decision

### Décisions de reprise — 2026-09-21

- Supabase est le référentiel métier des listes, abonnements, consentements, compteurs, exports et diagnostics. Resend est une projection d'envoi asynchrone, jamais une source de réconciliation vers Supabase.
- Les mutations de consentement écrivent d'abord l'état maître et un événement/outbox idempotent dans la même transaction. Elles ne contactent pas Resend directement.
- La conservation des événements d'audit métier est de **24 mois**. La purge est une commande planifiée distincte et auditable.
- La migration reste bloquée avant modification de schéma : les tables, view, triggers et RLS actuels ne sont pas versionnés dans ce dépôt et doivent être inventoriés dans la base cible.

Overbound implements a **4-phase email system** for compliance, segmentation, and engagement:

1. **Phase 1 (Unsubscribe)**: One-click unsubscribe links with secure tokens
2. **Phase 2 (Distribution Lists)**: Organize subscribers by thematic lists (marketing, events, news, volunteers)
3. **Phase 3 (Granular Preferences)**: Users control notification types + frequency
4. **Phase 4 (Admin Interface)**: Compose + send campaigns to lists, test before send

All phases share **strict RLS policies** and **GDPR compliance**.

---

## Rationale

### GDPR/CAN-SPAM Compliance

- **Unsubscribe required**: Legal obligation (GDPR Art. 21, CAN-SPAM Act)
- **Opt-in granular**: Users choose what emails they want (not opt-out)
- **Audit trail**: Track all unsub + pref changes
- **List segmentation**: Send relevant emails only

### User Experience

- **One-click unsub**: Make opt-out frictionless (RFC 8058)
- **Preferences center**: Users feel in control
- **Distribution lists**: Auto-subscribe new users to relevant lists (opt-out from there)

---

## Entities

### Phase 1: Unsubscribe System

**Tables**:
- `profiles.marketing_opt_in` — boolean flag (sync'd with Phase 3)
- No new table; uses token-based verification

**Flow**:
1. Generate secure token: `HMAC-SHA256(user_id + email + timestamp, SECRET_KEY)`
2. Include in email footer: `<a href="unsubscribe/[token]">Unsubscribe</a>`
3. User clicks → validate token → confirm → update profile

---

### Phase 2: Distribution Lists

**Tables**:

```sql
CREATE TABLE distribution_lists (
  id UUID PRIMARY KEY,
  name TEXT,
  slug TEXT UNIQUE,
  type TEXT IN ('marketing', 'events', 'news', 'volunteers', 'partners'),
  description TEXT,
  default_subscribed BOOLEAN DEFAULT true,
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMP,
  updated_at TIMESTAMP
)

CREATE TABLE list_subscriptions (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES auth.users,
  list_id UUID REFERENCES distribution_lists,
  subscribed BOOLEAN DEFAULT true,
  subscribed_at TIMESTAMP,
  UNIQUE(user_id, list_id)
)
```

**Seeded Lists**:
- `events-announcements` (events) — new race announcements
- `price-alerts` (marketing) — price change alerts
- `news-blog` (news) — blog updates
- `volunteers-recruitment` (volunteers) — bénévolat opportunities
- `partners-offers` (partners) — sponsor offers

**Logic**:
- New users auto-subscribed to `default_subscribed = true` lists
- Users can toggle subscription in preferences
- Admin can send to multiple lists (deduplicated by email)

---

### Phase 3: Granular Preferences

**Table**:

```sql
CREATE TABLE notification_preferences (
  id UUID PRIMARY KEY,
  user_id UUID UNIQUE REFERENCES auth.users,
  
  -- Email type toggles (boolean)
  announcements_enabled BOOLEAN DEFAULT true,
  price_alerts_enabled BOOLEAN DEFAULT true,
  news_enabled BOOLEAN DEFAULT true,
  volunteers_enabled BOOLEAN DEFAULT true,
  partners_enabled BOOLEAN DEFAULT true,
  
  -- Frequency (immediate, daily digest, weekly, never)
  digest_frequency TEXT DEFAULT 'immediate' IN ('immediate', 'daily', 'weekly', 'never'),
  
  created_at TIMESTAMP,
  updated_at TIMESTAMP
)
```

**Sync Logic** (Trigger):
- Whenever notification_preferences is updated
- Sync to list_subscriptions: enable/disable toggle = subscribe/unsubscribe from corresponding list
- Example: `announcements_enabled = false` → unsubscribe from events-announcements list

---

### Phase 4: Admin Interface

**Components**:
- Page: `/admin/distribution-lists`
- Composer: HTML + plaintext email
- Send: to one or multiple lists
- Test mode: send to admin only before full send

**Data captured**:
- Campaign slug, subject, recipients count
- Send time, delivery status, failures
- Email logs for audit

---

## Rules

### Phase 1: Unsubscribe (RFC 8058 Compliant)

```
Email Header:
List-Unsubscribe: <https://example.com/api/unsubscribe?token=ABC>
List-Unsubscribe-Post: List-Unsubscribe=One-Click-Unsubscribe

Email Footer:
<a href="https://example.com/unsubscribe/ABC">Se désinscrire</a>
```

**Token validation**:
- HMAC-SHA256(`user_id + email + timestamp`)
- Expiry: 90 days
- One-time use: prevent replay attacks

### Phase 2: Distribution Lists (RLS)

```sql
-- Public: anyone can see active lists
SELECT * FROM distribution_lists WHERE active = true

-- User can see own subscriptions
SELECT * FROM list_subscriptions WHERE user_id = auth.uid()

-- Admin can read all
SELECT * FROM distribution_lists  -- FOR ADMIN ONLY

-- System (RPC) can update subscriptions
UPDATE list_subscriptions WHERE ... -- SERVICE ROLE ONLY
```

### Phase 3: Preferences Consistency

**Constraint**: notification_preferences ↔ list_subscriptions must stay in sync

**Implementation**: Trigger `sync_notification_prefs_to_lists`

```sql
CREATE TRIGGER sync_notification_prefs_to_lists
AFTER INSERT OR UPDATE ON notification_preferences
FOR EACH ROW
EXECUTE FUNCTION fn_sync_notification_prefs_to_lists()
```

**Logic**:
- When announcements_enabled changes → toggle subscription to events-announcements list
- When digest_frequency = 'never' → unsubscribe from all lists (opt-out globally)

### Phase 4: Admin Send Workflow

**Steps**:
1. Compose email (subject, pre-header, HTML, plaintext)
2. Select lists
3. Click "Send Test" → emails to admin only
4. Review, adjust
5. Click "Send to X Recipients" → confirm → send via Resend
6. Track failures, log results

**Deduplicated**:
- If user on multiple lists → only one email sent (merge by email)

---

## Consequences

### Positive

- ✅ Full GDPR/CAN-SPAM compliance
- ✅ User control + engagement (users prefer subscribed)
- ✅ Admin simplicity (UI for campaign send)
- ✅ Audit trail (every pref change logged)

### Negative

- ❌ Trigger complexity (pref ↔ list sync must be reliable)
- ❌ 4 tables = more maintenance
- ❌ RLS policies tight (easy to lock accidentally)
- ❌ Token generation/validation fragile if timestamp/secret misaligned

---

## Implementation

See [implementation-guide-email.md](../guides/implementation-guide-email.md) for code examples, API endpoints, SQL snippets.

### Key Files

| File | Purpose |
|------|---------|
| [src/lib/email/unsubscribe.ts](../../../src/lib/email/unsubscribe.ts) | Token generation + validation |
| [src/app/api/preferences/[token]/route.ts](../../../src/app/api/preferences/[token]/route.ts) | Unsub handler (public) |
| [src/app/api/preferences/route.ts](../../../src/app/api/preferences/route.ts) | Preferences CRUD (authenticated) |
| [src/app/api/notification-preferences/route.ts](../../../src/app/api/notification-preferences/route.ts) | Granular prefs |
| [src/app/admin/distribution-lists/page.tsx](../../../src/app/admin/distribution-lists/page.tsx) | Admin list management |
| [src/components/admin/distribution-lists/EmailComposer.tsx](../../../src/components/admin/distribution-lists/EmailComposer.tsx) | Compose UI |
| [src/app/api/admin/distribution-lists/send-email/route.ts](../../../src/app/api/admin/distribution-lists/send-email/route.ts) | Send API |

---

## Testing

```typescript
describe('Phase 1: Unsubscribe', () => {
  it('should generate valid token', () => {
    // Generate token for user
    // Verify token validates (not expired, correct HMAC)
  })
  
  it('should reject expired token', () => {
    // Generate token with past timestamp
    // Verify rejected
  })
})

describe('Phase 2: Distribution Lists', () => {
  it('should auto-subscribe new users to default lists', () => {
    // Create new user
    // Verify list_subscriptions created for default lists
  })
})

describe('Phase 3: Preferences Sync', () => {
  it('should sync preference change to list subscription', () => {
    // Update announcements_enabled = false
    // Verify list_subscriptions.subscribed = false for events-announcements
  })
})

describe('Phase 4: Admin Send', () => {
  it('should compose + send to multiple lists (deduplicated)', () => {
    // 2 lists, 10 users each, 5 overlapping
    // Send campaign
    // Verify 15 emails sent (not 20)
  })
})
```

---

## Monitoring

### Queries

```sql
-- Unsub rate by day
SELECT DATE(created_at), COUNT(*) as unsubs
FROM email_logs
WHERE email_type = 'unsubscribe'
GROUP BY DATE(created_at)
ORDER BY DATE(created_at) DESC;

-- Subscription rate by list
SELECT dl.name, COUNT(ls.user_id) as subscribers
FROM distribution_lists dl
LEFT JOIN list_subscriptions ls ON dl.id = ls.list_id AND ls.subscribed = true
GROUP BY dl.id, dl.name;

-- Out-of-sync: user has pref enabled but not subscribed to list
SELECT p.user_id
FROM profiles p
JOIN notification_preferences np ON p.id = np.user_id
LEFT JOIN list_subscriptions ls ON p.id = ls.user_id
  AND ls.list_id = (SELECT id FROM distribution_lists WHERE slug = 'events-announcements')
WHERE np.announcements_enabled = true
  AND (ls.subscribed = false OR ls.id IS NULL);
```

### Alerts

- 🔴 **Critical**: Unsub rate spike (>5% in a day)
- 🟡 **Warning**: Out-of-sync pref ↔ list (consistency check)
- 🟢 **Info**: Campaign send status (successes, failures)
