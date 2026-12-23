import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/email/audience', () => ({ resolveAudience: vi.fn() }))
vi.mock('@/lib/email/campaign', () => ({ runCampaign: vi.fn() }))
vi.mock('@/lib/email/transport', () => ({ deliverMarketingMail: vi.fn(), MARKETING_PROVIDER: 'ses' }))
vi.mock('@/lib/email/unsubscribe', () => ({ generateMarketingUnsubscribeUrl: () => 'https://x.test/unsubscribe/token' }))

import { buildPatchMessage } from './patchCampaign'

describe('patch campaign message', () => {
  beforeEach(() => vi.clearAllMocks())

  it('fills the unsubscribe link in the HTML and the text, and keeps every image on a public URL', () => {
    const message = buildPatchMessage({ email: 'a@x.test' })

    for (const body of [message.html, message.text]) {
      expect(body).toContain('https://x.test/unsubscribe/token')
      expect(body).not.toContain('{{')
    }
    const sources = [...message.html.matchAll(/<img src="([^"]+)"/g)].map((match) => match[1])
    expect(sources).toHaveLength(4)
    for (const source of sources) expect(source).toMatch(/^https:\/\/www\.overbound-race\.com\//)
  })
})
