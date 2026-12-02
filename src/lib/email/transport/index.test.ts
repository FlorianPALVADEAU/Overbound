import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { sesMock } = vi.hoisted(() => ({ sesMock: vi.fn() }))

vi.mock('./ses', () => ({ sendMarketingEmail: sesMock }))

import { deliverMarketingMail, isMarketingTransportConfigured, MARKETING_REPLY_TO } from './index'

const message = { to: 'a@x.fr', subject: 'S', html: '<p>x</p>', unsubscribeUrl: 'https://x.test/u' }

describe('deliverMarketingMail reply-to', () => {
  beforeEach(() => {
    sesMock.mockResolvedValue({ ok: true, messageId: 'm' })
  })
  afterEach(() => {
    vi.clearAllMocks()
  })

  it('adds the team mailbox as reply-to', async () => {
    await deliverMarketingMail(message)

    expect(sesMock).toHaveBeenCalledWith(expect.objectContaining({ replyTo: MARKETING_REPLY_TO }))
  })

  it('keeps an explicit reply-to', async () => {
    await deliverMarketingMail({ ...message, replyTo: 'other@x.fr' })

    expect(sesMock).toHaveBeenCalledWith(expect.objectContaining({ replyTo: 'other@x.fr' }))
  })
})

describe('isMarketingTransportConfigured', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('needs the region, the sender and the configuration set', () => {
    vi.stubEnv('AWS_REGION', 'eu-north-1')
    vi.stubEnv('SES_FROM_MARKETING', 'Overbound <news@email.overbound-race.com>')
    vi.stubEnv('SES_CONFIGURATION_SET', 'overbound-marketing')
    expect(isMarketingTransportConfigured()).toBe(true)

    vi.stubEnv('SES_CONFIGURATION_SET', '')
    expect(isMarketingTransportConfigured()).toBe(false)
  })
})
