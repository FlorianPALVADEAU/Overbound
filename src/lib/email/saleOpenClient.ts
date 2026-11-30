/** Browser side of the "sales are open" mail: calls GET/POST /api/admin/emails/sale-open. */

const ENDPOINT = '/api/admin/emails/sale-open'

export interface SaleOpenPreview {
  /** Null without an event whose sales opening is set. */
  event: { title: string; salesStart: string | null; opened: boolean } | null
  subject: string
  total: number
  skippedForOpeningMail: number
  alreadySent: number
  remaining: number
}

export interface SaleOpenSendReport {
  total: number
  sent: number
  failed: number
  remaining: number
  alreadyDone: number
  suppressed: number
  aborted: string | null
}

export type SaleOpenResult<T> = { ok: true; data: T } | { ok: false; error: string }

/** A run is complete when nobody is left to mail and nothing failed. */
export function isSaleOpenReportComplete(report: SaleOpenSendReport): boolean {
  return report.failed === 0 && report.remaining === 0 && !report.aborted
}

const toNumber = (value: unknown) => (typeof value === 'number' ? value : 0)
const errorOf = (json: Record<string, unknown>, fallback: string) =>
  typeof json.error === 'string' ? json.error : fallback

async function call(init: RequestInit) {
  const response = await fetch(ENDPOINT, init)
  const json = (await response.json().catch(() => ({}))) as Record<string, unknown>
  return { status: response.status, json }
}

const post = (mode: 'self' | 'send') =>
  call({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode }) })

export async function fetchSaleOpenPreview(): Promise<SaleOpenResult<SaleOpenPreview>> {
  try {
    const { status, json } = await call({ method: 'GET' })
    if (status !== 200) return { ok: false, error: errorOf(json, 'Impossible de charger la campagne.') }
    const event = json.event as { title?: unknown; salesStart?: unknown; opened?: unknown } | null | undefined
    return {
      ok: true,
      data: {
        event: event
          ? {
              title: typeof event.title === 'string' ? event.title : '',
              salesStart: typeof event.salesStart === 'string' ? event.salesStart : null,
              opened: event.opened === true,
            }
          : null,
        subject: typeof json.subject === 'string' ? json.subject : '',
        total: toNumber(json.total),
        skippedForOpeningMail: toNumber(json.skippedForOpeningMail),
        alreadySent: toNumber(json.alreadySent),
        remaining: toNumber(json.remaining),
      },
    }
  } catch {
    return { ok: false, error: 'Connexion impossible.' }
  }
}

/** One test copy, sent to the logged-in admin. Works before the opening. */
export async function sendSaleOpenTestMail(): Promise<SaleOpenResult<{ message: string }>> {
  try {
    const { status, json } = await post('self')
    if (status !== 200) return { ok: false, error: errorOf(json, "Échec de l'envoi du test.") }
    return { ok: true, data: { message: typeof json.message === 'string' ? json.message : 'Test envoyé.' } }
  } catch {
    return { ok: false, error: 'Connexion impossible.' }
  }
}

/** Sends the campaign. Rerunning resumes it: the server skips addresses already mailed. */
export async function sendSaleOpenMails(): Promise<SaleOpenResult<SaleOpenSendReport>> {
  try {
    const { json } = await post('send')
    if (typeof json.error === 'string') return { ok: false, error: json.error }
    return {
      ok: true,
      data: {
        total: toNumber(json.total),
        sent: toNumber(json.sent),
        failed: toNumber(json.failed),
        remaining: toNumber(json.remaining),
        alreadyDone: toNumber(json.alreadyDone),
        suppressed: toNumber(json.suppressed),
        aborted: typeof json.aborted === 'string' ? json.aborted : null,
      },
    }
  } catch {
    return { ok: false, error: 'Connexion impossible.' }
  }
}
