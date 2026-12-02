import { SendEmailCommand } from '@aws-sdk/client-sesv2'
import { classifySesError, getSesClient, type SesSender } from './ses'

export interface TransactionalAttachment {
  filename: string
  /** Base64-encoded file content. */
  content: string
  contentType: string
}

export interface TransactionalEmail {
  /** Full mailbox, display name included. The domain must be a verified SES identity. */
  from: string
  to: string | string[]
  cc?: string | string[]
  replyTo?: string
  subject: string
  html?: string
  text?: string
  headers?: Record<string, string>
  attachments?: TransactionalAttachment[]
}

/**
 * Callers branch on `error`, never on a thrown exception: a refused send comes back in the result,
 * so a failed ticket email can be reported without breaking the registration that triggered it.
 */
export type TransactionalResult =
  | { data: { id: string }; error: null }
  | { data: null; error: { name: string; message: string } }

interface Deps {
  client?: SesSender
  configurationSet?: string
  sleep?: (ms: number) => Promise<void>
}

/** False when SES has no region: callers skip their work instead of failing every send. */
export const isTransactionalEmailConfigured = (): boolean => Boolean(process.env.AWS_REGION)

/** Three attempts in all: a registration spike can throttle SES, and a ticket must not be lost to it. */
const RETRY_DELAYS_MS = [300, 1200]

const toList = (value: string | string[] | undefined): string[] | undefined =>
  value === undefined ? undefined : Array.isArray(value) ? value : [value]

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function buildCommand(message: TransactionalEmail, configurationSet: string | undefined): SendEmailCommand {
  const headers = Object.entries(message.headers ?? {}).map(([Name, Value]) => ({ Name, Value }))

  return new SendEmailCommand({
    FromEmailAddress: message.from,
    ...(configurationSet ? { ConfigurationSetName: configurationSet } : {}),
    Destination: { ToAddresses: toList(message.to), CcAddresses: toList(message.cc) },
    ReplyToAddresses: message.replyTo ? [message.replyTo] : undefined,
    Content: {
      Simple: {
        Subject: { Data: message.subject, Charset: 'UTF-8' },
        Body: {
          ...(message.html ? { Html: { Data: message.html, Charset: 'UTF-8' } } : {}),
          ...(message.text ? { Text: { Data: message.text, Charset: 'UTF-8' } } : {}),
        },
        ...(headers.length > 0 ? { Headers: headers } : {}),
        ...(message.attachments?.length
          ? {
              Attachments: message.attachments.map((attachment) => ({
                FileName: attachment.filename,
                ContentType: attachment.contentType,
                ContentDisposition: 'ATTACHMENT' as const,
                ContentTransferEncoding: 'BASE64' as const,
                RawContent: Buffer.from(attachment.content, 'base64'),
              })),
            }
          : {}),
      },
    },
  })
}

function refused(name: string, message: string, subject?: string): TransactionalResult {
  // Many callers ignore `error`: this log is the one place every refused send is visible.
  console.error('[transactional-email] send refused', { code: name, message, subject })
  return { data: null, error: { name, message } }
}

/**
 * Sends one transactional email (ticket, receipt, confirmation) through Amazon SES.
 * Never throws for an expected failure. Retries transient SES errors, never permanent ones.
 */
export async function sendTransactionalEmail(
  message: TransactionalEmail,
  deps: Deps = {},
): Promise<TransactionalResult> {
  if (!deps.client && !isTransactionalEmailConfigured()) {
    return refused('CONFIG_MISSING', 'AWS_REGION is not set', message.subject)
  }
  if (!message.html && !message.text) {
    return refused('EMPTY_BODY', 'Transactional email needs an html or text body', message.subject)
  }

  const configurationSet = deps.configurationSet ?? (process.env.SES_CONFIGURATION_SET_TRANSACTIONAL || undefined)
  const client = deps.client ?? getSesClient()
  const sleep = deps.sleep ?? wait
  const command = buildCommand(message, configurationSet)

  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await client.send(command)
      return { data: { id: response.MessageId ?? '' }, error: null }
    } catch (error) {
      const failure = classifySesError(error)
      const delay = RETRY_DELAYS_MS[attempt]
      if (failure.kind === 'permanent' || delay === undefined) {
        return refused(failure.code, failure.message, message.subject)
      }
      await sleep(delay)
    }
  }
}
