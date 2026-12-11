import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextResponse } from 'next/server'

const resolve = vi.fn()
vi.mock('@/lib/ambassadors/creator/resolveCreatorAmbassador', () => ({ resolveCreatorAmbassador: (...args: unknown[]) => resolve(...args) }))
vi.mock('@/lib/ambassadors/season', () => ({ loadCurrentSeason: async () => ({ season: 2027, startedAt: '2026-11-02T00:00:00Z', endsAt: null }) }))
const submit = vi.fn()
vi.mock('@/lib/ambassadors/creator/submissions', () => ({ submitCreatorContribution: (...args: unknown[]) => submit(...args) }))
const teamEmail = vi.fn()
vi.mock('@/lib/ambassadors/creator/emails', () => ({ sendCreatorSubmissionTeamEmail: (...args: unknown[]) => teamEmail(...args) }))

import { POST } from './submissions/route'

const post = (body: unknown) =>
  POST(new Request('http://x/api/ambassadors/creator/submissions', { method: 'POST', body: JSON.stringify(body) }) as never)

beforeEach(() => {
  resolve.mockReset()
  submit.mockReset()
  teamEmail.mockReset()
  teamEmail.mockResolvedValue(undefined)
})

describe('POST /api/ambassadors/creator/submissions', () => {
  it('rejects an invalid body before any lookup', async () => {
    const response = await post({ kind: 'content', url: 'pas un lien' })
    expect(response.status).toBe(400)
    expect(resolve).not.toHaveBeenCalled()
  })

  it('returns the auth failure for a non-ambassador', async () => {
    resolve.mockResolvedValue({ ok: false, response: NextResponse.json({ error: 'Accès refusé' }, { status: 403 }) })
    expect((await post({ kind: 'relay', contact_name: 'Club', note: '' })).status).toBe(403)
    expect(submit).not.toHaveBeenCalled()
  })

  it('creates the submission', async () => {
    resolve.mockResolvedValue({ ok: true, session: { admin: {}, ambassadorId: 'a1', userId: 'u1', email: null, profile: null } })
    submit.mockResolvedValue({ ok: true, submission: { id: 's1' } })
    const response = await post({ kind: 'content', url: 'https://www.instagram.com/reel/ABC/', note: '' })
    expect(response.status).toBe(201)
    expect(await response.json()).toEqual({ submission: { id: 's1' } })
    expect(submit).toHaveBeenCalledWith({}, expect.objectContaining({ ambassadorId: 'a1', programYear: 2027 }))
    expect(teamEmail).toHaveBeenCalledWith({
      ambassador: { ambassadorId: 'a1', name: 'u1', email: 'email_inconnu' },
      submission: { id: 's1' },
    })
  })

  it('keeps the submission when the team email fails', async () => {
    resolve.mockResolvedValue({ ok: true, session: { admin: {}, ambassadorId: 'a1', userId: 'u1', email: 'abby@example.com', profile: { first_name: 'Abby', last_name: 'M' } } })
    submit.mockResolvedValue({ ok: true, submission: { id: 's1' } })
    teamEmail.mockRejectedValue(new Error('SES down'))
    const response = await post({ kind: 'relay', contact_name: 'Club', note: '' })
    expect(response.status).toBe(201)
    expect(teamEmail).toHaveBeenCalledWith(expect.objectContaining({ ambassador: expect.objectContaining({ email: 'abby@example.com' }) }))
  })

  it('answers 409 on a duplicate link', async () => {
    resolve.mockResolvedValue({ ok: true, session: { admin: {}, ambassadorId: 'a1' } })
    submit.mockResolvedValue({ ok: false, reason: 'DUPLICATE' })
    expect((await post({ kind: 'content', url: 'https://www.instagram.com/reel/ABC/', note: '' })).status).toBe(409)
  })
})
