import { beforeEach, describe, expect, it, vi } from 'vitest'

const send = vi.fn()
vi.mock('@/lib/email/transport/transactional', () => ({ sendTransactionalEmail: (...args: unknown[]) => send(...args) }))

import { sendCreatorClaimTeamEmail, sendCreatorDecisionEmail, sendCreatorSubmissionTeamEmail } from './emails'
import type { CreatorSubmission } from './types'

const ambassador = { ambassadorId: 'a1', name: 'Abby <script>', email: 'abby@example.com' }
const submission = {
  id: 's1',
  kind: 'content',
  url: 'https://www.instagram.com/reel/ABC/?x="y"',
  contact_name: null,
  note: 'Vidéo <b>virale</b>',
  created_at: '2027-01-10T10:00:00Z',
} as CreatorSubmission

beforeEach(() => {
  send.mockReset()
  send.mockResolvedValue({ data: { id: 'm1' }, error: null })
})

describe('sendCreatorSubmissionTeamEmail', () => {
  it('mails the team with escaped ambassador fields and a link to the queue', async () => {
    await sendCreatorSubmissionTeamEmail({ ambassador, submission })
    const mail = send.mock.calls[0][0]
    expect(mail).toMatchObject({ to: 'contact@overbound-race.com', subject: 'Créateur : nouveau contenu à valider' })
    expect(mail.html).toContain('Abby &lt;script&gt;')
    expect(mail.html).toContain('Vidéo &lt;b&gt;virale&lt;/b&gt;')
    expect(mail.html).not.toContain('<script>')
    expect(mail.html).toContain('/dashboard/ambassadors/creator')
  })

  it('throws when SES refuses the mail', async () => {
    send.mockResolvedValue({ data: null, error: { message: 'throttled' } })
    await expect(sendCreatorSubmissionTeamEmail({ ambassador, submission })).rejects.toThrow('SES: throttled')
  })
})

describe('sendCreatorClaimTeamEmail', () => {
  const reward = { reward_level: 1, reward_name: 'Patch Overbound', claimed_at: '2027-01-10T10:00:00Z' }

  it('asks the team to hand over a reward without code', async () => {
    await sendCreatorClaimTeamEmail({ ambassador, reward, promoCode: null })
    expect(send.mock.calls[0][0]).toMatchObject({ subject: 'Créateur : récompense à remettre' })
    expect(send.mock.calls[0][0].html).toContain('/dashboard/ambassadors/a1')
  })

  it('only informs when a discount code was generated', async () => {
    await sendCreatorClaimTeamEmail({ ambassador, reward, promoCode: 'CREA-AB23CD45' })
    expect(send.mock.calls[0][0]).toMatchObject({ subject: 'Créateur : code de réduction généré' })
    expect(send.mock.calls[0][0].html).toContain('CREA-AB23CD45')
  })
})

describe('sendCreatorDecisionEmail', () => {
  it('announces the points and the unlocked rewards to the ambassador', async () => {
    await sendCreatorDecisionEmail({
      to: 'abby@example.com',
      firstName: 'Abby',
      submission: { kind: 'content', url: 'https://x.test/v', contact_name: null, status: 'approved', points_awarded: 2, decision_reason: '300 abonnés <3' },
      unlockedRewards: ['Patch Overbound'],
    })
    const mail = send.mock.calls[0][0]
    expect(mail).toMatchObject({ to: 'abby@example.com', subject: 'Créateur : +2 points créateur' })
    expect(mail.html).toContain('300 abonnés &lt;3')
    expect(mail.html).toContain('Patch Overbound')
    expect(mail.html).toContain('Réclame-la')
  })

  it('gives the reason of a refusal and throws when SES refuses', async () => {
    const params = {
      to: 'abby@example.com',
      firstName: null,
      submission: { kind: 'relay' as const, url: null, contact_name: 'Club X', status: 'rejected' as const, points_awarded: 0, decision_reason: 'Club déjà partenaire' },
      unlockedRewards: [],
    }
    await sendCreatorDecisionEmail(params)
    expect(send.mock.calls[0][0]).toMatchObject({ subject: 'Créateur : soumission non retenue' })
    expect(send.mock.calls[0][0].html).toContain('Club déjà partenaire')
    send.mockResolvedValue({ data: null, error: { message: 'throttled' } })
    await expect(sendCreatorDecisionEmail(params)).rejects.toThrow('SES: throttled')
  })

  it('says the decision was revised and gives the new total', async () => {
    await sendCreatorDecisionEmail({
      to: 'abby@example.com',
      firstName: 'Abby',
      submission: { kind: 'content', url: 'https://x.test/v', contact_name: null, status: 'approved', points_awarded: 3, decision_reason: 'Finalement 12 inscrits' },
      unlockedRewards: [],
      revised: true,
    })
    expect(send.mock.calls[0][0]).toMatchObject({ subject: 'Créateur : décision revue' })
    expect(send.mock.calls[0][0].html).toContain('désormais <strong>3 points créateur</strong> au total')
  })
})
