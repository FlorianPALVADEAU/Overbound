# Implementation Guide: Email Distribution & Preferences

**For**: Developers implementing email features  
**Related**: [FDR-0007](../fdr/FDR-0007-email-distribution-and-preferences.md), [ADR-0006](../adr/ADR-0006-marketing-email-ses-supabase-audience.md)

> **2026-12-01 — lire avant le reste.** Amazon SES est le seul fournisseur d'envoi. L'audience marketing vient de Supabase (`resolveAudience()`, `src/lib/email/audience.ts`), l'envoi marketing passe par `runCampaign()`. Le transactionnel passe par `sendTransactionalEmail()` (`src/lib/email/transport/transactional.ts`, ADR-0007). Resend n'existe plus dans le code. Les
> sections « Resend Segments », « Include in Email (Resend Template) » et les requêtes sur `email_logs`
> ci-dessous décrivent l'ancien chemin ; la section « Envoi marketing (SES + Supabase) » les remplace.

---

## Quick Start

### To Send Email Campaign via Admin

1. Go to `/admin` → "Distribution Lists"
2. Click "Composer un email"
3. Fill form:
   - **Sujet** (required)
   - **Pré-header** (optional, shown in inbox)
   - **Contenu HTML** (required)
   - **Contenu Texte brut** (optional)
4. Select lists + mode (test or send)
5. Logo + footer added automatically

### To Make User Manage Preferences

1. User → `/account` → "Préférences de notifications"
2. Enable/disable email types
3. Set digest frequency (immédiat, quotidien, hebdo, jamais)
4. Saved automatically

---

## Consentement et segments (2026-11-08)

- Une ligne `list_subscriptions` abonnée doit avoir une `source`. Sans source ou en `legacy-unproven*`, elle ne reçoit **aucun** mail marketing (`hasProvenConsent`).
- Nouveau compte : abonné à rien. Ne jamais remettre un défaut à `true` dans `create_notification_preferences_for_new_user`.
- Écrire un abonnement : toujours avec une `source`. Pour les comptes, passer par `notification_preferences` (le trigger recopie) ou écrire les deux tables.
- Re-consentement : `POST /api/admin/emails/reconsent` en `dry_run`, puis `self` (test à soi), puis `all`. Relancer la campagne ne touche que ceux qui n'ont pas répondu.
- Segment d'envoi : `resolveSegmentedAudience({ listIds, segment, eventId })`. `registered` et `not_registered` lisent `registrations` (non annulées), `volunteers` lit `volunteer_applications`.

## Envoi marketing (SES + Supabase)

### Chemin d'un envoi

1. `resolveAudience({ listIds | slugs })` retourne les destinataires uniques en minuscules : abonnés
   avec compte et sans compte, sans les adresses de `email_suppressions`.
2. `runCampaign({ campaignKey, recipients, send, provider })` (`src/lib/email/campaign.ts`) envoie
   par paquets de 14 par seconde, avec un budget de 45 s.
3. `send` appelle `deliverMarketingMail()` (`src/lib/email/transport/`), qui choisit SES ou Resend.
4. Chaque résultat est écrit dans `marketing_sends` (`campaign_key`, `email`). Le rapport retourné
   (`sent`, `failed`, `alreadyDone`, `suppressed`, `remaining`, `ledgerErrors`, `aborted`) est renvoyé à l'admin.

### Règles à respecter

- Un envoi de masse passe toujours par `runCampaign()`. Ne pas appeler `emails.send` en boucle.
- `remaining > 0` : le budget est épuisé. Relancer la même campagne ; les adresses `sent` sont sautées.
- `aborted` non nul : deux paquets entiers ont échoué (mauvaise configuration, panne). Corriger, puis relancer.
- La clé de campagne dérive du contenu : mêmes listes et même contenu égalent une campagne. Pour renvoyer, changer le sujet.
- Tout mail marketing contient un lien `generateMarketingUnsubscribeUrl({ email, userId })` et les en-têtes `List-Unsubscribe`.
- Le transactionnel (`src/lib/email.ts`, billets, reçus, `eventOpenings.ts`) passe par `sendTransactionalEmail()`, jamais par `runCampaign()`. Il retourne `{ data, error }` sans lever d'exception : toujours tester `error`.

### Variables d'environnement

| Variable | Rôle |
|---|---|
| `SES_CONFIGURATION_SET_TRANSACTIONAL` | Facultatif. Configuration Set du transactionnel (métriques, bounces vers SNS) |
| `AWS_REGION`, `SES_FROM_MARKETING`, `SES_CONFIGURATION_SET` | Requises pour que SES soit configuré ; clés AWS dans Vercel uniquement |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Clés IAM dédiées à SES |

### Bounces et plaintes

Le webhook `POST /api/webhooks/ses` (SNS, signature vérifiée) alimente `email_suppressions`. Une plainte
désinscrit aussi l'utilisateur. Test : envoyer à `bounce@simulator.amazonses.com` et
`complaint@simulator.amazonses.com`, puis vérifier la suppression.

### Montée en charge

Réputation neuve : 50, 200, 500, puis toute la base, un palier par jour. Arrêter si bounce > 2 % ou
plainte > 0,1 %. Ne jamais envoyer à toute la base le premier jour.

### Requêtes utiles

```sql
-- Résultat d'une campagne
SELECT status, COUNT(*) FROM marketing_sends WHERE campaign_key = 'CAMPAIGN_KEY' GROUP BY status;

-- Échecs d'une campagne
SELECT email, status, error, attempts FROM marketing_sends
WHERE campaign_key = 'CAMPAIGN_KEY' AND status <> 'sent';

-- Adresses supprimées par raison
SELECT reason, COUNT(*) FROM email_suppressions GROUP BY reason;
```

---

## API Endpoints

### Public (No Auth)

```
GET  /api/preferences/[token]
     Unsubscribe confirmation page (token-based, 90-day expiry)

GET  /api/unsubscribe?token=ABC
     One-click unsubscribe (RFC 8058)
```

### Authenticated

```
GET  /api/notification-preferences
     Get user's preferences

PATCH /api/notification-preferences
      Update preferences (announcements_enabled, digest_frequency, etc)

GET  /api/preferences
     Current user's full subscription state
```

### Admin

```
GET  /api/admin/distribution-lists
     List all distribution lists + stats

POST /api/admin/distribution-lists/send-email
     Compose + send campaign
     Params: subject, preheader, html, plaintext, list_ids[], is_test
```

### Newsletter Popup + Resend Segments

```
POST /api/promotions/popup-subscribe
     - Adds contact to marketing audiences
     - Adds contact to "unregistered" segment (if configured)

POST /api/registrations/create
POST /api/webhooks/stripe
     - Marks contact as registered
     - Removes contact from "unregistered" segment
     - Keeps contact in general marketing audience
```

Required env for unregistered segmentation:

```
RESEND_SEGMENT_UNREGISTERED_ID=...
```

---

## Code Snippets

### Generate Unsubscribe Link

```typescript
import { generateUnsubscribeUrl } from '@/lib/email/unsubscribe'

const url = await generateUnsubscribeUrl(userId, email)
// → https://example.com/preferences/eyJhbGc...
```

### Include in Email (Resend Template)

```html
<footer style="margin-top: 40px; border-top: 1px solid #eee; padding-top: 20px;">
  <p style="font-size: 12px; color: #666;">
    <a href="{{ unsubscribeUrl }}" style="color: #0066cc;">Se désinscrire</a>
  </p>
</footer>
```

### Fetch User Preferences

```typescript
// Get preferences
const { data } = await supabase
  .from('notification_preferences')
  .select('*')
  .eq('user_id', userId)
  .single()

// Result: {
//   announcements_enabled: true,
//   price_alerts_enabled: false,
//   digest_frequency: 'daily',
//   ...
// }
```

### Update Preferences

```typescript
const { error } = await supabase
  .from('notification_preferences')
  .update({
    announcements_enabled: false,
    digest_frequency: 'never'
  })
  .eq('user_id', userId)

// Trigger syncs to list_subscriptions automatically
```

### Check if Subscribed to List

```typescript
const { data } = await supabase
  .from('list_subscriptions')
  .select('subscribed')
  .eq('user_id', userId)
  .eq('list_id', listId)  // or slug
  .single()

const isSubscribed = data?.subscribed ?? false
```

---

## Email Composer HTML Guide

### Template Structure

```html
<!-- LOGO + CONTENT + FOOTER added automatically, write only body -->

<h1 style="color: #111827; font-size: 28px; margin-bottom: 16px;">
  Titre de l'email
</h1>

<p style="color: #374151; font-size: 16px; line-height: 1.6; margin-bottom: 16px;">
  Salut!
</p>

<!-- Highlight box -->
<div style="background-color: #f3f4f6; border-left: 4px solid #3b82f6; padding: 16px; margin: 24px 0;">
  <p style="margin: 0; color: #1f2937; font-size: 14px;">
    <strong>Important:</strong> Message clé
  </p>
</div>

<!-- CTA Button -->
<div style="text-align: center; margin: 32px 0;">
  <a href="https://example.com/events/my-event"
     style="display: inline-block; background-color: #3b82f6; color: #ffffff;
            padding: 14px 32px; text-decoration: none; border-radius: 8px;
            font-weight: bold; font-size: 16px;">
    Je m'inscris maintenant
  </a>
</div>

<!-- Unordered list -->
<ul style="color: #374151; font-size: 16px; line-height: 1.8; margin-bottom: 24px;">
  <li>Point 1</li>
  <li>Point 2</li>
  <li>Point 3</li>
</ul>
```

### Best Practices

- ✅ Keep content width < 600px
- ✅ Use inline CSS (not <style> tags)
- ✅ Use web-safe fonts (Arial, Helvetica, Georgia)
- ✅ ALT text for images
- ✅ Test rendering in Gmail, Outlook, Apple Mail

### What Gets Added Automatically

```
[TOP]
<header>
  <img src="logo.png" />
</header>

[YOUR CONTENT HERE]

[FOOTER]
<footer>
  <p>Vous recevez cet email car...</p>
  <a href="[UNSUBSCRIBE_TOKEN]">Se désinscrire</a>
  <p>© 2026 Overbound</p>
</footer>
```

---

## SQL Reference

### Email Log Types

```
# Transactional
- ticket_confirmation
- document_required
- document_approved
- event_update

# Marketing
- marketing_new_event
- marketing_price_change
- marketing_promo
- volunteer_recruitment

# Preferences
- preference_optin
- preference_optout
- unsubscribe
```

### Distribution List Types

```
- marketing  : Promos, offres
- events     : Annonces courses
- news       : Blog + actualités
- volunteers : Recrutement bénévoles
- partners   : Offres partenaires
```

### Triggers (PostgreSQL)

```sql
-- Sync notification prefs to list subscriptions
CREATE TRIGGER sync_notification_prefs_to_lists
AFTER INSERT OR UPDATE ON notification_preferences
FOR EACH ROW
EXECUTE FUNCTION fn_sync_notification_prefs_to_lists();

-- Create default prefs on new user
CREATE TRIGGER create_notification_prefs_on_profile_creation
AFTER INSERT ON profiles
FOR EACH ROW
EXECUTE FUNCTION fn_create_notification_prefs_on_profile_creation();
```

### RLS Policies

```sql
-- notification_preferences
CREATE POLICY "users_can_read_own_prefs"
  ON notification_preferences FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR is_admin());

-- list_subscriptions
CREATE POLICY "users_can_read_own_subscriptions"
  ON list_subscriptions FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR is_admin());

-- distribution_lists (read-only for users)
CREATE POLICY "authenticated_can_read_lists"
  ON distribution_lists FOR SELECT
  TO authenticated
  USING (active = true OR is_admin());
```

---

## Debugging Queries

### Check User Subscription State

```sql
SELECT 
  p.email,
  np.announcements_enabled,
  np.price_alerts_enabled,
  np.digest_frequency,
  COUNT(ls.id) as list_count
FROM profiles p
JOIN notification_preferences np ON p.id = np.user_id
LEFT JOIN list_subscriptions ls ON p.id = ls.user_id AND ls.subscribed = true
WHERE p.email = 'user@example.com'
GROUP BY p.email, np.*;
```

### Check Campaign Delivery

```sql
SELECT 
  email_id, subject,
  COUNT(*) as total,
  SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as delivered,
  SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed
FROM email_logs
WHERE campaign_id = 'CAMPAIGN_ID'
GROUP BY email_id, subject;
```

### Unsub Stats

```sql
SELECT 
  DATE(created_at) as date,
  COUNT(*) as unsubs,
  COUNT(*) * 100.0 / (SELECT COUNT(*) FROM profiles WHERE created_at::date = DATE(email_logs.created_at)) as pct
FROM email_logs
WHERE email_type = 'unsubscribe'
GROUP BY DATE(created_at)
ORDER BY date DESC;
```

---

## Testing

```typescript
describe('Unsubscribe Flow', () => {
  it('should generate and validate token', async () => {
    const token = await generateUnsubscribeUrl('user-id', 'user@example.com')
    const result = await validateUnsubscribeToken(token)
    expect(result.user_id).toBe('user-id')
  })
  
  it('should reject expired token', async () => {
    // Generate old token (>90 days)
    const result = await validateUnsubscribeToken(oldToken)
    expect(result).toBeNull()
  })
})

describe('Admin Campaign Send', () => {
  it('should send to multiple lists (deduplicated)', async () => {
    // Send to lists A (10 users) + B (10 users), 5 overlapping
    // Verify 15 emails sent (not 20)
  })
})
```

---

## Monitoring Checklist

- [ ] Unsub rate < 1% per month
- [ ] Campaign delivery > 95% (no bounces)
- [ ] Preferences in sync with list subscriptions (no orphans)
- [ ] Tokens expire after 90 days
- [ ] Admin can test emails before sending
