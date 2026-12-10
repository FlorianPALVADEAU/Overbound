import { createHash } from 'node:crypto'

const LINE_SEPARATOR = new RegExp(String.fromCharCode(0x2028), 'g')
const PARAGRAPH_SEPARATOR = new RegExp(String.fromCharCode(0x2029), 'g')

/**
 * JSON for a value embedded in an inline `<script>`. `JSON.stringify` alone
 * keeps `</script>`, `<!--` and the U+2028/U+2029 line separators, which close
 * the script block or break the parser: pentest 2026-12-10, CAND-04.
 */
export function serializeForInlineScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(LINE_SEPARATOR, '\\u2028')
    .replace(PARAGRAPH_SEPARATOR, '\\u2029')
}

/** CSP source for exactly this inline script body, nothing else may run. */
export function cspHashSource(scriptBody: string): string {
  return `'sha256-${createHash('sha256').update(scriptBody, 'utf8').digest('base64')}'`
}
