import { afterEach, describe, expect, it, vi } from 'vitest'
import { SendEmailCommand } from '@aws-sdk/client-sesv2'
import { sendTransactionalEmail, type TransactionalEmail } from './transactional'

const message: TransactionalEmail = {
  from: "Florian d'Overbound <no-reply@overbound-race.com>",
  to: 'runner@example.com',
  replyTo: 'contact@overbound-race.com',
  subject: 'Ton billet — Ultra Arena',
  html: '<p>Billet</p>',
}

const sleep = vi.fn().mockResolvedValue(undefined)

function sesError(name: string, status?: number) {
  return Object.assign(new Error(`${name} happened`), { name, $metadata: { httpStatusCode: status } })
}

describe('sendTransactionalEmail', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('sends through SES and returns the message id in a Resend-shaped result', async () => {
    // The deploy environment sets this variable: the default must not depend on it.
    vi.stubEnv('SES_CONFIGURATION_SET_TRANSACTIONAL', '')
    const send = vi.fn().mockResolvedValue({ MessageId: 'ses-1' })

    const result = await sendTransactionalEmail(message, { client: { send }, sleep })

    expect(result).toEqual({ data: { id: 'ses-1' }, error: null })
    const command = send.mock.calls[0][0] as SendEmailCommand
    expect(command.input.FromEmailAddress).toBe(message.from)
    expect(command.input.Destination).toEqual({ ToAddresses: ['runner@example.com'], CcAddresses: undefined })
    expect(command.input.ReplyToAddresses).toEqual(['contact@overbound-race.com'])
    expect(command.input.Content?.Simple?.Subject?.Data).toBe(message.subject)
    expect(command.input.Content?.Simple?.Body?.Html?.Data).toBe('<p>Billet</p>')
    expect(command.input.ConfigurationSetName).toBeUndefined()
    expect(command.input.Content?.Simple?.Headers).toBeUndefined()
    expect(command.input.Content?.Simple?.Attachments).toBeUndefined()
  })

  it('adds the configuration set, cc and custom headers when given', async () => {
    const send = vi.fn().mockResolvedValue({ MessageId: 'ses-2' })

    await sendTransactionalEmail(
      { ...message, cc: 'parent@example.com', headers: { 'List-Unsubscribe': '<https://x.test/u>' } },
      { client: { send }, configurationSet: 'overbound-transactional', sleep },
    )

    const input = (send.mock.calls[0][0] as SendEmailCommand).input
    expect(input.ConfigurationSetName).toBe('overbound-transactional')
    expect(input.Destination?.CcAddresses).toEqual(['parent@example.com'])
    expect(input.Content?.Simple?.Headers).toEqual([{ Name: 'List-Unsubscribe', Value: '<https://x.test/u>' }])
  })

  it('attaches files as raw bytes decoded from base64', async () => {
    const send = vi.fn().mockResolvedValue({ MessageId: 'ses-3' })
    const content = Buffer.from('%PDF-1.4 test').toString('base64')

    await sendTransactionalEmail(
      { ...message, attachments: [{ filename: 'autorisation-parentale.pdf', content, contentType: 'application/pdf' }] },
      { client: { send }, sleep },
    )

    const attachment = (send.mock.calls[0][0] as SendEmailCommand).input.Content?.Simple?.Attachments?.[0]
    expect(attachment?.FileName).toBe('autorisation-parentale.pdf')
    expect(attachment?.ContentType).toBe('application/pdf')
    expect(attachment?.ContentTransferEncoding).toBe('BASE64')
    expect(Buffer.from(attachment?.RawContent as Uint8Array).toString()).toBe('%PDF-1.4 test')
  })

  it('retries a throttled send and succeeds', async () => {
    const send = vi
      .fn()
      .mockRejectedValueOnce(sesError('TooManyRequestsException', 429))
      .mockResolvedValueOnce({ MessageId: 'ses-4' })

    const result = await sendTransactionalEmail(message, { client: { send }, sleep })

    expect(result).toEqual({ data: { id: 'ses-4' }, error: null })
    expect(send).toHaveBeenCalledTimes(2)
  })

  it('gives up after three attempts on a persistent transient error', async () => {
    const send = vi.fn().mockRejectedValue(sesError('ServiceUnavailable', 503))

    const result = await sendTransactionalEmail(message, { client: { send }, sleep })

    expect(send).toHaveBeenCalledTimes(3)
    expect(result).toEqual({
      data: null,
      error: { name: 'ServiceUnavailable', message: 'ServiceUnavailable happened' },
    })
  })

  it('does not retry a permanent rejection', async () => {
    const send = vi.fn().mockRejectedValue(sesError('MessageRejected', 400))

    const result = await sendTransactionalEmail(message, { client: { send }, sleep })

    expect(send).toHaveBeenCalledTimes(1)
    expect(result.error?.name).toBe('MessageRejected')
  })

  it('refuses a message with no body without calling SES', async () => {
    const send = vi.fn()

    const result = await sendTransactionalEmail({ ...message, html: undefined }, { client: { send }, sleep })

    expect(send).not.toHaveBeenCalled()
    expect(result.error?.name).toBe('EMPTY_BODY')
  })
})
