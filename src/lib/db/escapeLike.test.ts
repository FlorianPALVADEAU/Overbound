import { describe, expect, it } from 'vitest'
import { escapeLike } from './escapeLike'

describe('escapeLike', () => {
  it('leaves a plain code untouched', () => {
    expect(escapeLike('LUOFF30')).toBe('LUOFF30')
  })

  it('neutralises the wildcards, so a code cannot be probed by prefix', () => {
    expect(escapeLike('A%')).toBe('A\\%')
    expect(escapeLike('LUOFF3_')).toBe('LUOFF3\\_')
    expect(escapeLike('%')).toBe('\\%')
  })

  it('escapes the escape character itself', () => {
    expect(escapeLike('a\\b')).toBe('a\\\\b')
  })
})
