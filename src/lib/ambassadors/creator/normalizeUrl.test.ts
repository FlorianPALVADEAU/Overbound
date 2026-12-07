import { describe, expect, it } from 'vitest'
import { normalizeContentUrl } from './normalizeUrl'

describe('normalizeContentUrl', () => {
  it('ignores scheme, www, trailing slash and tracking params', () => {
    const a = normalizeContentUrl('https://www.instagram.com/reel/DgZ0KuyxNmN/?igsh=abc&utm_source=x')
    const b = normalizeContentUrl('instagram.com/reel/DgZ0KuyxNmN')
    expect(a).toBe('instagram.com/reel/DgZ0KuyxNmN')
    expect(a).toBe(b)
  })

  it('treats the youtube forms of one video as the same link', () => {
    const long = normalizeContentUrl('https://www.youtube.com/watch?v=abc123&feature=share')
    expect(long).toBe(normalizeContentUrl('https://youtu.be/abc123?si=zzz'))
    expect(long).toBe(normalizeContentUrl('https://youtube.com/shorts/abc123'))
  })

  it('keeps different videos different', () => {
    expect(normalizeContentUrl('https://youtu.be/aaa')).not.toBe(normalizeContentUrl('https://youtu.be/bbb'))
  })

  it('rejects empty, malformed and non http links', () => {
    expect(normalizeContentUrl('')).toBeNull()
    expect(normalizeContentUrl('javascript:alert(1)')).toBeNull()
    expect(normalizeContentUrl('ftp://example.com/x')).toBeNull()
  })
})
