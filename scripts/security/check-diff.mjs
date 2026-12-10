#!/usr/bin/env node
/**
 * Pre-commit security gate. Reads the staged diff and refuses the commit when an added line
 * matches a pattern behind a past vulnerability (pentest 2026-12-10, ADR-0008).
 *
 * Only added lines are checked, so existing code never blocks a commit. A rule that fires on a
 * line which is safe for a documented reason can be silenced on that line with
 * `security-gate-ignore: <rule-id> <reason>` in a comment.
 *
 * Usage: node scripts/security/check-diff.mjs            (staged changes, used by the hook)
 *        node scripts/security/check-diff.mjs --base main (changes of the branch since main)
 */
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

/** Files that must never enter the repository. */
export const FORBIDDEN_PATHS = [
  { id: 'pentest-material', pattern: /^TEMP\//, message: 'Rapports et exports locaux : jamais dans git.' },
  { id: 'env-file', pattern: /(^|\/)\.env(\.[^/]*)?$/, allow: /\.env\.example$/, message: 'Fichier de secrets.' },
  { id: 'db-dump', pattern: /(^|\/)(\.db-dumps\/|[^/]*dump[^/]*\.sql$)/i, message: 'Dump de base : données personnelles.' },
]

/**
 * Rules on added lines. `scope` limits a rule to some files. `severity: 'error'` blocks the
 * commit, `'warning'` only prints.
 */
export const LINE_RULES = [
  {
    id: 'secret-literal',
    severity: 'error',
    scope: /./,
    pattern: /(sk_live_[0-9a-zA-Z]{10,}|rk_live_[0-9a-zA-Z]{10,}|whsec_[0-9a-zA-Z]{10,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|"role"\s*:\s*"service_role")/,
    message: 'Secret en clair. Le mettre dans une variable d’environnement Vercel.',
  },
  {
    id: 'public-secret-env',
    severity: 'error',
    scope: /\.(ts|tsx|js|mjs)$/,
    pattern: /NEXT_PUBLIC_[A-Z0-9_]*(SERVICE_ROLE|SECRET|PRIVATE)/,
    message: 'Une variable NEXT_PUBLIC_ est envoyée au navigateur : jamais de secret dedans.',
  },
  {
    id: 'sql-grant-client',
    severity: 'error',
    scope: /\.sql$/,
    pattern: /\bgrant\b(?!.*\bselect\b).*\bto\b.*\b(anon|public)\b/i,
    message: 'Écriture ou exécution accordée à anon ou public. Passer par le serveur (service_role).',
  },
  {
    id: 'sql-grant-execute-authenticated',
    severity: 'error',
    scope: /\.sql$/,
    pattern: /\bgrant\s+execute\b.*\bto\b.*\bauthenticated\b/i,
    message: 'Une RPC appelée par un client contourne les contrôles du serveur. Accorder au service_role.',
  },
  {
    id: 'sql-permissive-policy',
    severity: 'error',
    scope: /\.sql$/,
    pattern: /(with\s+check\s*\(\s*true\s*\)|auth\.role\(\)\s*=\s*'authenticated')/i,
    message: 'Politique qui laisse écrire tout le monde, ou tout utilisateur connecté.',
  },
  {
    id: 'sql-using-true',
    severity: 'warning',
    scope: /\.sql$/,
    pattern: /\busing\s*\(\s*true\s*\)/i,
    message: 'Lecture ouverte à tous : seulement pour du catalogue public, jamais pour des données personnelles.',
  },
  {
    id: 'sql-storage-bucket-only',
    severity: 'warning',
    scope: /\.sql$/,
    pattern: /bucket_id\s*=\s*'[^']+'\s*\)?\s*;?\s*$/i,
    message: 'Politique storage filtrée sur le seul bucket : la restreindre au dossier de l’utilisateur (auth.uid()).',
  },
  {
    id: 'dangerous-html',
    severity: 'warning',
    scope: /\.(tsx|ts)$/,
    pattern: /dangerouslySetInnerHTML/,
    message: 'HTML brut : n’y mettre que du contenu échappé (serializeForInlineScript, JSON-LD).',
  },
  {
    id: 'postgrest-filter-interpolation',
    severity: 'warning',
    scope: /\.(ts|tsx)$/,
    pattern: /\.(or|filter)\(\s*`[^`]*\$\{/,
    message: 'Filtre PostgREST construit avec une valeur : la valider (regex stricte) avant, sinon injection de filtre.',
  },
  {
    id: 'naive-relative-redirect',
    severity: 'warning',
    scope: /\.(ts|tsx)$/,
    pattern: /startsWith\(\s*['"]\/['"]\s*\)/,
    message: 'startsWith("/") accepte //site.com et /\\site.com. Utiliser isSafeRelativePath.',
  },
  {
    id: 'admin-client-in-browser',
    severity: 'error',
    scope: /\.(ts|tsx)$/,
    pattern: /supabaseAdmin|SUPABASE_SERVICE_ROLE_KEY/,
    onlyIfFileMatches: /^\s*['"]use client['"]/m,
    message: 'Clé service_role dans un composant client.',
  },
  {
    id: 'reflected-query-in-html',
    severity: 'warning',
    scope: /route\.(ts|tsx)$/,
    pattern: /searchParams\.get\([^)]*\)[^;]*`|`[^`]*\$\{[^}]*searchParams/,
    message: 'Paramètre d’URL recopié dans une réponse : risque de XSS réfléchi (CAND-04).',
  },
]

const GATE_FILES = /^scripts\/security\/check-diff(\.test)?\.mjs$/

const SQL_FILE_RULES = [
  {
    id: 'sql-definer-without-search-path',
    severity: 'error',
    test: (text) => /security\s+definer/i.test(text) && !/set\s+search_path/i.test(text),
    message: 'SECURITY DEFINER sans « set search_path » : détournement de fonction possible.',
  },
  {
    id: 'sql-definer-without-revoke',
    severity: 'error',
    test: (text) => /security\s+definer/i.test(text) && !/revoke\s+execute/i.test(text),
    message: 'SECURITY DEFINER sans « revoke execute ... from public, anon, authenticated ».',
  },
  {
    id: 'sql-table-without-rls',
    severity: 'error',
    test: (text) => /create\s+table/i.test(text) && !/enable\s+row\s+level\s+security/i.test(text),
    message: 'Nouvelle table sans « alter table ... enable row level security ».',
  },
  {
    id: 'sql-view-without-invoker',
    severity: 'error',
    test: (text) => /create\s+(or\s+replace\s+)?view/i.test(text) && !/security_invoker\s*=\s*(true|on)/i.test(text),
    message: 'Vue sans « with (security_invoker = true) » : elle contourne RLS.',
  },
]

/** True when the text carries `security-gate-ignore: <rule-id> [<rule-id>...] <reason>` for the rule. */
const ignored = (text, ruleId) =>
  [...text.matchAll(/security-gate-ignore:([^\n]*)/g)].some((match) => match[1].split(/\s+/).includes(ruleId))

/** Parses a unified diff with zero context into { file, added: [{ line, number }] }. */
export function parseDiff(diff) {
  const files = []
  let current = null
  let lineNumber = 0
  for (const raw of diff.split('\n')) {
    if (raw.startsWith('+++ ')) {
      const path = raw.slice(4).replace(/^b\//, '')
      current = path === '/dev/null' ? null : { file: path, added: [] }
      if (current) files.push(current)
      continue
    }
    const hunk = raw.match(/^@@ -\d+(?:,\d+)? \+(\d+)/)
    if (hunk) {
      lineNumber = Number(hunk[1])
      continue
    }
    if (!current) continue
    if (raw.startsWith('+') && !raw.startsWith('+++')) {
      current.added.push({ line: raw.slice(1), number: lineNumber })
      lineNumber += 1
    } else if (!raw.startsWith('-')) {
      lineNumber += 1
    }
  }
  return files
}

/**
 * Returns the findings for parsed diff files. `readFile(path)` gives the staged content, used by
 * the file-level SQL rules and by rules limited to some files.
 */
export function findIssues(files, readFile) {
  const findings = []
  for (const { file, added } of files) {
    for (const rule of FORBIDDEN_PATHS) {
      if (rule.pattern.test(file) && !(rule.allow && rule.allow.test(file))) {
        findings.push({ severity: 'error', rule: rule.id, file, line: 0, message: rule.message })
      }
    }
    if (added.length === 0) continue

    // The gate's own rules and fixtures quote the patterns they look for.
    if (GATE_FILES.test(file)) continue

    const content = readFile(file) ?? ''
    const isSql = file.endsWith('.sql')
    for (const rule of LINE_RULES) {
      if (!rule.scope.test(file)) continue
      if (rule.onlyIfFileMatches && !rule.onlyIfFileMatches.test(content)) continue
      for (const { line, number } of added) {
        // A SQL comment (rollback notes, examples) is not executed.
        if (isSql && /^\s*--/.test(line)) continue
        if (rule.pattern.test(line) && !ignored(line, rule.id)) {
          findings.push({ severity: rule.severity, rule: rule.id, file, line: number, message: rule.message })
        }
      }
    }

    if (/^supabase\/migrations\/.*\.sql$/.test(file)) {
      const addedText = added
        .map(({ line }) => line)
        .filter((line) => !/^\s*--/.test(line))
        .join('\n')
      for (const rule of SQL_FILE_RULES) {
        if (rule.test(addedText) && !ignored(content, rule.id)) {
          findings.push({ severity: rule.severity, rule: rule.id, file, line: 0, message: rule.message })
        }
      }
    }
  }
  return findings
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
}

function main() {
  const baseIndex = process.argv.indexOf('--base')
  const base = baseIndex > -1 ? process.argv[baseIndex + 1] : null
  const diffArgs = base
    ? ['diff', '--unified=0', '--no-color', '--diff-filter=ACMR', `${base}...HEAD`]
    : ['diff', '--cached', '--unified=0', '--no-color', '--diff-filter=ACMR']
  const files = parseDiff(git(diffArgs))
  const readFile = (path) => {
    try {
      return base ? git(['show', `HEAD:${path}`]) : git(['show', `:${path}`])
    } catch {
      return null
    }
  }

  const findings = findIssues(files, readFile)
  const errors = findings.filter((finding) => finding.severity === 'error')
  for (const finding of findings) {
    const where = finding.line ? `${finding.file}:${finding.line}` : finding.file
    console.log(`${finding.severity === 'error' ? 'ERREUR ' : 'ATTENTION'} [${finding.rule}] ${where}\n  ${finding.message}`)
  }
  if (errors.length > 0) {
    console.log(`\nsecurity-gate : ${errors.length} erreur(s), commit refusé. Voir .claude/skills/security-gate/SKILL.md.`)
    process.exit(1)
  }
  if (findings.length > 0) console.log('\nsecurity-gate : avertissements à relire, commit autorisé.')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
