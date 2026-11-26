import { describe, expect, it } from 'vitest'
import { formatCountdown } from './seatHold'

describe('formatCountdown', () => {
  it('shows minutes and padded seconds', () => {
    expect(formatCountdown(14 * 60_000 + 5_000)).toBe('14:05')
    expect(formatCountdown(60_000)).toBe('1:00')
  })

  it('rounds a partial second up and never goes negative', () => {
    expect(formatCountdown(59_100)).toBe('1:00')
    expect(formatCountdown(-500)).toBe('0:00')
  })
})
