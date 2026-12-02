// @vitest-environment node
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Real SES v2 client, real request serialization, fake SES endpoint: proves what actually goes on
 * the wire (sender, recipients, headers, base64 attachment) and how throttling is absorbed.
 */

interface CapturedRequest {
  path: string
  body: {
    FromEmailAddress?: string
    Destination?: { ToAddresses?: string[]; CcAddresses?: string[] }
    ReplyToAddresses?: string[]
    ConfigurationSetName?: string
    Content?: {
      Simple?: {
        Subject?: { Data?: string }
        Body?: { Html?: { Data?: string }; Text?: { Data?: string } }
        Headers?: { Name: string; Value: string }[]
        Attachments?: { FileName: string; ContentType: string; RawContent: string }[]
      }
    }
  }
}

const captured: CapturedRequest[] = []
let responder: (attempt: number) => { status: number; body: unknown } = () => ({
  status: 200,
  body: { MessageId: 'stub-message-id' },
})
let server: Server

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let raw = ''
    request.on('data', (chunk) => (raw += chunk))
    request.on('end', () => resolve(raw))
    request.on('error', reject)
  })
}

beforeAll(async () => {
  server = createServer(async (request: IncomingMessage, response: ServerResponse) => {
    const body = JSON.parse((await readBody(request)) || '{}')
    captured.push({ path: request.url ?? '', body })
    const { status, body: payload } = responder(captured.length)
    response.writeHead(status, { 'content-type': 'application/json' })
    response.end(JSON.stringify(payload))
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  vi.stubEnv('AWS_ENDPOINT_URL_SESV2', `http://127.0.0.1:${port}`)
  vi.stubEnv('AWS_REGION', 'eu-north-1')
  vi.stubEnv('AWS_ACCESS_KEY_ID', 'test')
  vi.stubEnv('AWS_SECRET_ACCESS_KEY', 'test')
  vi.stubEnv('SES_CONFIGURATION_SET_TRANSACTIONAL', 'overbound-transactional')
})

afterAll(async () => {
  vi.unstubAllEnvs()
  await new Promise<void>((resolve) => server.close(() => resolve()))
})

beforeEach(() => {
  captured.length = 0
  responder = () => ({ status: 200, body: { MessageId: 'stub-message-id' } })
})

const ticketParams = {
  to: 'runner@example.com',
  participantName: 'Alex Runner',
  eventTitle: 'Ultra Arena 2026',
  eventDate: '12 septembre 2026',
  eventLocation: 'Île de loisirs de Saint-Quentin-en-Yvelines',
  ticketName: 'Primal OPEN',
  qrUrl: 'https://overbound-race.com/qr/abc123',
  manageUrl: 'https://overbound-race.com/account/tickets?ticket=abc123',
}

describe('transactional mail over the SES v2 wire', () => {
  it('delivers a ticket with the expected sender, recipient, subject and body', async () => {
    const { sendTicketEmail } = await import('@/lib/email')

    const result = await sendTicketEmail(ticketParams)

    expect(result).toEqual({ data: { id: 'stub-message-id' }, error: null })
    expect(captured).toHaveLength(1)
    const { path, body } = captured[0]
    expect(path).toBe('/v2/email/outbound-emails')
    expect(body.FromEmailAddress).toBe("Florian d'Overbound <no-reply@overbound-race.com>")
    expect(body.Destination?.ToAddresses).toEqual(['runner@example.com'])
    expect(body.ReplyToAddresses).toEqual(['contact@overbound-race.com'])
    expect(body.ConfigurationSetName).toBe('overbound-transactional')
    expect(body.Content?.Simple?.Subject?.Data).toBe('Ton billet — Ultra Arena 2026')
    expect(body.Content?.Simple?.Body?.Html?.Data).toContain('Alex Runner')
    expect(body.Content?.Simple?.Attachments).toBeUndefined()
  })

  it('attaches the parental authorization PDF and copies the representative on a minor ticket', async () => {
    const { sendTicketEmail } = await import('@/lib/email')

    await sendTicketEmail({ ...ticketParams, isMinor: true, cc: 'anne.martin@example.com' })

    const { body } = captured[0]
    expect(body.Destination?.CcAddresses).toEqual(['anne.martin@example.com'])
    const attachment = body.Content?.Simple?.Attachments?.[0]
    expect(attachment?.FileName).toBe('autorisation-parentale.pdf')
    expect(attachment?.ContentType).toBe('application/pdf')
    expect(Buffer.from(attachment?.RawContent ?? '', 'base64').subarray(0, 4).toString()).toBe('%PDF')
  })

  it('delivers a receipt from the formal sender', async () => {
    const { sendReceiptEmail } = await import('@/lib/email')

    const result = await sendReceiptEmail({
      to: 'runner@example.com',
      firstName: 'Alex',
      invoiceNumber: 'OB-0001',
      invoiceDate: '1 décembre 2026',
      eventName: 'Ultra Arena 2026',
      items: [{ description: 'Billet Primal OPEN', quantity: 1, unitPrice: 45, total: 45 }],
      subtotal: 45,
      total: 45,
      paymentMethod: 'Carte',
    })

    expect(result.error).toBeNull()
    expect(captured[0].body.FromEmailAddress).toBe('Overbound <no-reply@overbound-race.com>')
    expect(captured[0].body.Content?.Simple?.Subject?.Data).toBe('Reçu de paiement — Ultra Arena 2026')
  })

  it('absorbs a throttling burst: SES answers 429 once, the ticket still goes out', async () => {
    responder = (attempt) =>
      attempt === 1
        ? { status: 429, body: { __type: 'TooManyRequestsException', message: 'Slow down' } }
        : { status: 200, body: { MessageId: 'after-throttle' } }
    const { sendTicketEmail } = await import('@/lib/email')

    const result = await sendTicketEmail(ticketParams)

    expect(result).toEqual({ data: { id: 'after-throttle' }, error: null })
    expect(captured).toHaveLength(2)
  })

  it('reports an unverified sender as an error, without retrying it', async () => {
    responder = () => ({
      status: 400,
      body: { __type: 'MessageRejected', message: 'Email address is not verified.' },
    })
    const { sendTicketEmail } = await import('@/lib/email')

    const result = await sendTicketEmail(ticketParams)

    expect(result.data).toBeNull()
    expect(result.error).toMatchObject({ name: 'MessageRejected' })
    expect(captured).toHaveLength(1)
  })
})
