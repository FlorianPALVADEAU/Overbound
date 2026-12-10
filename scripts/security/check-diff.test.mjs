import { describe, expect, it } from 'vitest'
import { findIssues, parseDiff } from './check-diff.mjs'

const diffOf = (file, lines) =>
  [`diff --git a/${file} b/${file}`, `+++ b/${file}`, `@@ -0,0 +1,${lines.length} @@`, ...lines.map((line) => `+${line}`)].join('\n')

const check = (file, lines, content = lines.join('\n')) =>
  findIssues(parseDiff(diffOf(file, lines)), () => content).map(({ rule, severity }) => `${severity}:${rule}`)

describe('parseDiff', () => {
  it('keeps added lines with their line numbers', () => {
    const diff = ['+++ b/a.ts', '@@ -3,0 +4,2 @@', '+one', '+two', '+++ b/b.ts', '@@ -1 +1 @@', '-old', '+new'].join('\n')
    expect(parseDiff(diff)).toEqual([
      { file: 'a.ts', added: [{ line: 'one', number: 4 }, { line: 'two', number: 5 }] },
      { file: 'b.ts', added: [{ line: 'new', number: 1 }] },
    ])
  })
})

describe('findIssues: past vulnerabilities are refused', () => {
  it('CAND-11/07: an RPC executable by a client', () => {
    expect(check('supabase/migrations/x.sql', ['grant execute on function public.f(uuid) to anon;'])).toContain(
      'error:sql-grant-client',
    )
    expect(check('supabase/migrations/x.sql', ['grant execute on function public.f(uuid) to authenticated;'])).toContain(
      'error:sql-grant-execute-authenticated',
    )
  })

  it('a SECURITY DEFINER function without search_path or revoke', () => {
    const issues = check('supabase/migrations/x.sql', ['create function public.f() returns void language sql security definer as $$ select 1 $$;'])
    expect(issues).toContain('error:sql-definer-without-search-path')
    expect(issues).toContain('error:sql-definer-without-revoke')
  })

  it('CAND-01/03: a view without security_invoker', () => {
    expect(check('supabase/migrations/x.sql', ['create view public.v as select 1;'])).toContain('error:sql-view-without-invoker')
    expect(check('supabase/migrations/x.sql', ['create view public.v with (security_invoker = true) as select 1;'])).toEqual([])
  })

  it('a table without RLS', () => {
    expect(check('supabase/migrations/x.sql', ['create table public.t (id uuid);'])).toContain('error:sql-table-without-rls')
    expect(
      check('supabase/migrations/x.sql', ['create table public.t (id uuid);', 'alter table public.t enable row level security;']),
    ).toEqual([])
  })

  it('a write policy open to every signed-in user', () => {
    expect(
      check('supabase/migrations/x.sql', ["create policy p on public.events for update using (auth.role() = 'authenticated');"]),
    ).toContain('error:sql-permissive-policy')
    expect(check('supabase/migrations/x.sql', ['create policy p on public.t for insert with check (true);'])).toContain(
      'error:sql-permissive-policy',
    )
  })

  it('secrets and pentest material', () => {
    expect(check('src/lib/x.ts', ["const key = 'sk_live_abcdefghijklmnop'"])).toContain('error:secret-literal')
    expect(check('src/lib/x.ts', ['const k = process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY'])).toContain(
      'error:public-secret-env',
    )
    expect(check('TEMP/pentest-audit/report.md', ['x'])).toContain('error:pentest-material')
    expect(check('.env.local', ['A=1'])).toContain('error:env-file')
    expect(check('.env.example', ['A='])).toEqual([])
  })

  it('the service role key in a client component', () => {
    expect(check('src/components/X.tsx', ["'use client'", 'const admin = supabaseAdmin()'])).toContain(
      'error:admin-client-in-browser',
    )
    expect(check('src/app/api/x/route.ts', ['const admin = supabaseAdmin()'])).toEqual([])
  })

  it('CAND-05: a naive relative redirect check is flagged', () => {
    expect(check('src/app/auth/login/page.tsx', ["if (next.startsWith('/')) router.push(next)"])).toContain(
      'warning:naive-relative-redirect',
    )
  })

  it('a documented exception is accepted', () => {
    expect(
      check('supabase/migrations/x.sql', [
        'grant execute on function public.is_group_member(uuid) to anon, authenticated; -- security-gate-ignore: sql-grant-client sql-grant-execute-authenticated RLS',
      ]),
    ).toEqual([])
  })

  it('accepts a granted SELECT and plain code', () => {
    expect(check('supabase/migrations/x.sql', ['grant select on public.events to anon;'])).toEqual([])
    expect(check('src/lib/x.ts', ['export const sum = (a: number, b: number) => a + b'])).toEqual([])
  })
})
