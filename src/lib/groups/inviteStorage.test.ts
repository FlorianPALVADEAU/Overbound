// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetInviteCode, readRememberedInviteCode, rememberInviteCode } from './inviteStorage'

describe('invite storage', () => {
  beforeEach(() => window.localStorage.clear())
  afterEach(() => vi.useRealTimers())

  it('remembers a valid code in upper case', () => {
    rememberInviteCode('ab12cd34')
    expect(readRememberedInviteCode()).toBe('AB12CD34')
  })

  it('ignores a malformed code', () => {
    rememberInviteCode('<script>')
    expect(readRememberedInviteCode()).toBeNull()
  })

  it('drops a code older than 30 days', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-01T10:00:00Z'))
    rememberInviteCode('AB12CD34')
    vi.setSystemTime(new Date('2027-01-05T10:00:00Z'))
    expect(readRememberedInviteCode()).toBeNull()
  })

  it('forgets a code on demand', () => {
    rememberInviteCode('AB12CD34')
    forgetInviteCode()
    expect(readRememberedInviteCode()).toBeNull()
  })
})
