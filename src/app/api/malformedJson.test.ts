import { describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

vi.mock('@/lib/sentry', () => ({ captureException: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({
  supabaseAdmin: () => { throw new Error('must not reach the database') },
  createSupabaseServer: async () => { throw new Error('must not reach the database') },
  createClient: async () => { throw new Error('must not reach the database') },
}))

import { POST as validatePromo } from './promotions/validate/route'
import { POST as unsubscribe } from './unsubscribe/route'
import { POST as logConsent } from './consent/log/route'
import { POST as popupSubscribe } from './promotions/popup-subscribe/route'
import { POST as createRegistration } from './registrations/create/route'

const handlers = { validatePromo, unsubscribe, logConsent, popupSubscribe, createRegistration }
const send = (handler: (request: NextRequest) => Promise<Response>, body: string) =>
  handler(new NextRequest('http://localhost/api/x', { method: 'POST', body, headers: { 'content-type': 'application/json' } }))

describe('public POST routes on a malformed body', () => {
  for (const [name, handler] of Object.entries(handlers)) {
    for (const body of ['{', 'null']) {
      it(`${name} answers 4xx, not a server error, for ${body}`, async () => {
        const response = await send(handler as never, body)
        expect(response.status).toBeGreaterThanOrEqual(400)
        expect(response.status).toBeLessThan(500)
      })
    }
  }
})
