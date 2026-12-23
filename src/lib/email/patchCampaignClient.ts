/** Browser side of the patch offer mail: calls GET/POST /api/admin/emails/patch-offer. */

const ENDPOINT = '/api/admin/emails/patch-offer'

export interface PatchMailPreview {
  /** False once the offer is over: only the test can still be sent. */
  active: boolean
  subject: string
  total: number
  alreadySent: number
  remaining: number
}

export interface PatchMailSendReport {
  total: number
  sent: number
  failed: number
  remaining: number
  alreadyDone: number
  suppressed: number
  aborted: string | null
}

export type PatchMailResult<T> = { ok: true; data: T } | { ok: false; error: string }

/** A run is complete when nobody is left to mail and nothing failed. */
export function isPatchMailReportComplete(report: PatchMailSendReport): boolean {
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

export async function fetchPatchMailPreview(): Promise<PatchMailResult<PatchMailPreview>> {
  try {
    const { status, json } = await call({ method: 'GET' })
    if (status !== 200) return { ok: false, error: errorOf(json, 'Impossible de charger la campagne.') }
    return {
      ok: true,
      data: {
        active: json.active === true,
        subject: typeof json.subject === 'string' ? json.subject : '',
        total: toNumber(json.total),
        alreadySent: toNumber(json.alreadySent),
        remaining: toNumber(json.remaining),
      },
    }
  } catch {
    return { ok: false, error: 'Connexion impossible.' }
  }
}

/** One test copy, sent to the logged-in admin. Works outside the offer. */
export async function sendPatchMailTestMail(): Promise<PatchMailResult<{ message: string }>> {
  try {
    const { status, json } = await post('self')
    if (status !== 200) return { ok: false, error: errorOf(json, "Échec de l'envoi du test.") }
    return { ok: true, data: { message: typeof json.message === 'string' ? json.message : 'Test envoyé.' } }
  } catch {
    return { ok: false, error: 'Connexion impossible.' }
  }
}

/** Sends the campaign. Rerunning resumes it: the server skips addresses already mailed. */
export async function sendPatchMailMails(): Promise<PatchMailResult<PatchMailSendReport>> {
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
