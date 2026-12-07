import { describe, expect, it } from 'vitest'
import { submitCreatorContribution } from './submissions'
import { createFakeAdmin } from './testAdmin'

const row = { id: 's1', ambassador_id: 'a1', kind: 'content', status: 'pending' }

describe('submitCreatorContribution', () => {
  it('stores a content link with its normalized form', async () => {
    const { admin, calls } = createFakeAdmin([{ data: row, error: null }])
    const result = await submitCreatorContribution(admin, {
      ambassadorId: 'a1',
      programYear: 2027,
      input: { kind: 'content', url: 'https://www.instagram.com/reel/ABC/?utm_source=ig', note: '' },
    })

    expect(result).toEqual({ ok: true, submission: row })
    const inserted = calls.find((c) => c.method === 'insert')?.args[0] as Record<string, unknown>
    expect(inserted).toMatchObject({ ambassador_id: 'a1', program_year: 2027, kind: 'content', contact_name: null })
    expect(inserted.normalized_url).toBeTruthy()
    expect(String(inserted.normalized_url)).not.toContain('utm_source')
  })

  it('stores a club relay with the contact name and no link', async () => {
    const { admin, calls } = createFakeAdmin([{ data: { ...row, kind: 'relay' }, error: null }])
    await submitCreatorContribution(admin, {
      ambassadorId: 'a1',
      programYear: 2027,
      input: { kind: 'relay', contact_name: 'Club Athlé 78', note: 'Affiche posée' },
    })
    expect(calls.find((c) => c.method === 'insert')?.args[0]).toMatchObject({
      kind: 'relay',
      url: null,
      normalized_url: null,
      contact_name: 'Club Athlé 78',
    })
  })

  it('reports a link already sent by the same ambassador', async () => {
    const { admin } = createFakeAdmin([{ data: null, error: { code: '23505' } }])
    expect(
      await submitCreatorContribution(admin, {
        ambassadorId: 'a1',
        programYear: 2027,
        input: { kind: 'content', url: 'https://www.instagram.com/reel/ABC/', note: '' },
      }),
    ).toEqual({ ok: false, reason: 'DUPLICATE' })
  })

  it('refuses a content link that cannot be normalized, without touching the database', async () => {
    const { admin, calls } = createFakeAdmin([])
    expect(
      await submitCreatorContribution(admin, { ambassadorId: 'a1', programYear: 2027, input: { kind: 'content', url: 'pas un lien', note: '' } }),
    ).toEqual({ ok: false, reason: 'INVALID_URL' })
    expect(calls).toHaveLength(0)
  })

  it('throws on any other database error', async () => {
    const { admin } = createFakeAdmin([{ data: null, error: new Error('db down') }])
    await expect(
      submitCreatorContribution(admin, {
        ambassadorId: 'a1',
        programYear: 2027,
        input: { kind: 'content', url: 'https://www.instagram.com/reel/XYZ/', note: '' },
      }),
    ).rejects.toThrow('db down')
  })
})
