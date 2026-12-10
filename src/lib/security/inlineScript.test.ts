import { describe, expect, it } from 'vitest'
import { cspHashSource, serializeForInlineScript } from './inlineScript'

describe('serializeForInlineScript', () => {
  it('cannot close the surrounding script block', () => {
    const out = serializeForInlineScript({ error: '</script><script>alert(1)</script><!--' })

    expect(out).not.toMatch(/[<>]/)
    expect(JSON.parse(out)).toEqual({ error: '</script><script>alert(1)</script><!--' })
  })

  it('escapes line separators that end a JS string literal', () => {
    const out = serializeForInlineScript('a\u2028b\u2029c')

    expect(out).not.toMatch(/[\u2028\u2029]/)
    expect(JSON.parse(out)).toBe('a\u2028b\u2029c')
  })
})

describe('cspHashSource', () => {
  it('returns a quoted sha256 source', () => {
    expect(cspHashSource('x')).toMatch(/^'sha256-[A-Za-z0-9+/]+=*'$/)
  })
})
