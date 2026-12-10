---
name: security-gate
description: Security review of Overbound changes before a commit or a pull request. Use before any commit, and whenever a change touches an API route, authentication, payment or checkout, a Supabase migration (RLS, grants, functions, views, storage), a redirect, HTML built from user input, or personal data. Also use for "security check", "audit de sécurité", "avant de commit".
---

# Security gate (Overbound)

Overbound handles payments, health documents and the marketing consent register. A pentest on
2026-12-10 found 14 flaws, several critical (ADR-0008). This skill prevents the same classes of
flaw from coming back. Run it on the change, not on the whole repository.

## 1. Run the automatic checks

```bash
npm run security:staged      # staged diff, same check as the pre-commit hook
npm run security:branch      # every change of the branch since main
npx tsc --noEmit
npx vitest run <touched folders>
```

The pre-commit hook (`.githooks/pre-commit`, enabled by `npm install` through `prepare`) blocks a
commit on any `ERREUR`. Read every `ATTENTION` line and say why it is safe. Never commit with
`--no-verify`. A reviewed exception goes on the line itself:
`-- security-gate-ignore: <rule-id> <reason>` (SQL) or `// security-gate-ignore: <rule-id> <reason>`.

## 2. Review the change against these rules

Answer each question that applies. A "no" is a finding to fix before the commit.

### Database (supabase/migrations)
- Is every new table created with `enable row level security` and a policy per command?
- Do write policies check ownership (`auth.uid() = user_id`) or an admin role, never
  `auth.role() = 'authenticated'` or `true`?
- Is every new function `revoke execute ... from public, anon, authenticated` and granted to
  `service_role` only? Functions are called by the server, never by the browser.
- Does every `SECURITY DEFINER` function set `search_path` and check the caller itself when it
  writes (a definer trigger writes before RLS runs: CAND-10)?
- Is every view `with (security_invoker = true)` and not granted to anon?
- Can a user change a privilege column (`profiles.role`, statuses, amounts)? The trigger
  `guard_profile_role` and column grants must stay.
- Storage: a public bucket has no SELECT policy (it would allow listing). A private bucket policy
  is scoped to `(storage.foldername(name))[1] = auth.uid()::text`.
- After the user applies a migration by hand, ask them to run `supabase/tests/security_invariants.sql`:
  zero rows expected. Never apply a migration yourself.

### API routes
- Is the caller authenticated on the server (`supabase.auth.getUser()`, `requireAdmin`), and is
  every id from the request checked against that user before use?
- Is the body validated with Zod, including formats (`paymentIntentId` regex) before it reaches a
  PostgREST filter or `.or()`?
- Does the route trust a price, a promo code, a role or an order shape sent by the browser? The
  server recomputes it, or verifies a server signature (`orderBinding.ts`: signed free order,
  `order_fingerprint` on the PaymentIntent).
- Is `supabaseAdmin()` used only after the authorization check, and never in a `'use client'` file?

### Browser-facing output
- Is any URL parameter written into HTML or a script? Use fixed messages, or
  `serializeForInlineScript` plus a CSP hash (`/auth/callback/popup`, CAND-04).
- Does a redirect target come from the request? Use `isSafeRelativePath` / `resolveSafeNextPath`
  (`src/lib/auth/clientValidation.ts`), never `startsWith('/')`.
- Does a new remote image host use an exact hostname, never a wildcard (CAND-06)?

### Data and secrets
- No secret in code or in a `NEXT_PUBLIC_` variable. No production data, dump, export or pentest
  report in git (`TEMP/` is ignored).
- No personal data in logs: ids, not emails.

## 3. Prove it

- Every fixed flaw gets a regression test that fails on the old code (see
  `src/app/api/registrations/create/route.test.ts`, block "payment proof").
- After a deployment, replay the black-box probes:
  `SITE_URL=https://www.overbound-race.com npm run security:probe` (Caido: see the header of
  `scripts/security/pentest-regression.mjs`). Every line must read PASS.

## 4. Report

List findings as `file:line, rule, risk, fix`. State plainly what was checked and what was not
(for example: "migration not applied, invariants not run").
