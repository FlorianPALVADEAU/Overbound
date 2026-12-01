import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

const { createSupabaseServerMock, supabaseAdminMock } = vi.hoisted(() => ({
  createSupabaseServerMock: vi.fn(),
  supabaseAdminMock: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServer: createSupabaseServerMock,
  supabaseAdmin: supabaseAdminMock,
}))

const { sendTicketEmailMock } = vi.hoisted(() => ({ sendTicketEmailMock: vi.fn() }))
vi.mock('@/lib/email', () => ({ sendTicketEmail: sendTicketEmailMock }))
vi.mock('@/lib/qrcode/upload', () => ({ resolveQrImageUrl: async (token: string) => `https://qr.example/${token}` }))

import { GET, POST } from './route'

const REGISTRATION = {
  id: 'reg-1',
  user_id: 'user-1',
  event_id: 'event-1',
  email: 'chloe@example.com',
  created_at: '2026-12-01T06:21:14Z',
  cancelled_at: null,
  tshirt_size: null,
  start_time: '2027-04-24T10:10:00Z',
  wave_index: 2,
  bib_number: 113,
  qr_code_token: 'qr-1',
  ticket: { name: 'OPEN - Ultra Arena' },
  event: { title: 'Backyard', date: '2027-04-24T06:00:00Z', location: 'SQY', tshirt_offer_quota: 100 },
}

const VALID_BODY = {
  participant: {
    firstName: 'Chloé',
    lastName: 'Lansardiere',
    birthDate: '2002-08-11',
    emergencyContactName: 'Marie',
    emergencyContactPhone: '0600000000',
    medicalInfo: '',
    healthDataConsent: false,
  },
  tshirtSize: 'M',
  signatureImage: 'data:image/png;base64,AAAA',
  disclaimer: { read: true, accepted: true, rulebookAccepted: true },
}

interface AdminOptions {
  registration?: typeof REGISTRATION | null
  signatureContexts?: string[]
  insertError?: { code: string } | null
}

const mockAdmin = ({ registration = REGISTRATION, signatureContexts = [], insertError = null }: AdminOptions = {}) => {
  const inserted: unknown[] = []
  const updates: unknown[] = []
  supabaseAdminMock.mockReturnValue({
    from(table: string) {
      if (table === 'registrations') {
        return {
          select: (_columns: string, options?: { head?: boolean }) => {
            if (options?.head) {
              const chain: Record<string, unknown> = {}
              const self = () => chain
              Object.assign(chain, { eq: self, is: self, lte: async () => ({ count: 10, error: null }) })
              return chain
            }
            return { eq: () => ({ maybeSingle: async () => ({ data: registration, error: null }) }) }
          },
          update: (values: unknown) => {
            updates.push(values)
            return { eq: async () => ({ error: null }) }
          },
        }
      }
      if (table === 'registration_signatures') {
        return {
          select: () => ({ eq: async () => ({ data: signatureContexts.map((context) => ({ context })), error: null }) }),
          insert: async (row: unknown) => {
            inserted.push(row)
            return { error: insertError }
          },
        }
      }
      if (table === 'profiles') {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { first_name: 'Chloé', last_name: 'L', date_of_birth: '2002-08-11' } }) }) }) }
      }
      throw new Error(`Unexpected table: ${table}`)
    },
  })
  return { inserted, updates }
}

const mockUser = (user: { id: string; email: string } | null) =>
  createSupabaseServerMock.mockResolvedValue({ auth: { getUser: async () => ({ data: { user } }) } })

const post = (body: unknown) =>
  POST(new NextRequest('http://localhost/api/account/registrations/reg-1/complete', { method: 'POST', body: JSON.stringify(body) }), {
    params: Promise.resolve({ id: 'reg-1' }),
  })

describe('account registration completion', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sendTicketEmailMock.mockResolvedValue({ error: null })
    mockUser({ id: 'user-1', email: 'chloe@example.com' })
  })

  it('stores the purchase waiver and the T-shirt size of a registration without waiver', async () => {
    const { inserted, updates } = mockAdmin()
    const response = await post(VALID_BODY)

    expect(response.status).toBe(200)
    expect(inserted).toHaveLength(1)
    expect(inserted[0]).toMatchObject({ registration_id: 'reg-1', context: 'purchase', signer_user_id: 'user-1' })
    expect(updates).toEqual([{ tshirt_size: 'M' }])
    expect(sendTicketEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'chloe@example.com', bibNumber: 113, qrUrl: 'https://qr.example/qr-1', participantName: 'Chloé Lansardiere' }),
    )
  })

  it('keeps the signature when the ticket email fails', async () => {
    sendTicketEmailMock.mockResolvedValue({ error: { message: 'refused' } })
    const { inserted } = mockAdmin()
    const response = await post(VALID_BODY)

    expect(response.status).toBe(200)
    expect(inserted).toHaveLength(1)
  })

  it('refuses a registration that already has its waiver', async () => {
    const { inserted } = mockAdmin({ signatureContexts: ['purchase'] })
    const response = await post(VALID_BODY)

    expect(response.status).toBe(409)
    expect(inserted).toHaveLength(0)
    expect(sendTicketEmailMock).not.toHaveBeenCalled()
  })

  it('answers 409 when two submissions race on the unique waiver per registration', async () => {
    mockAdmin({ insertError: { code: '23505' } })
    expect((await post(VALID_BODY)).status).toBe(409)
  })

  it('does not reveal a registration that belongs to someone else', async () => {
    mockAdmin({ registration: { ...REGISTRATION, user_id: 'someone-else' } })
    expect((await post(VALID_BODY)).status).toBe(404)
  })

  it('refuses a minor and an unsigned submission', async () => {
    mockAdmin()
    expect((await post({ ...VALID_BODY, participant: { ...VALID_BODY.participant, birthDate: '2015-01-01' } })).status).toBe(422)
    expect((await post({ ...VALID_BODY, signatureImage: '' })).status).toBe(400)
  })

  it('requires a signed-in user', async () => {
    mockUser(null)
    mockAdmin()
    expect((await post(VALID_BODY)).status).toBe(401)
  })

  it('offers the T-shirt size only inside the quota, and the profile as defaults', async () => {
    mockAdmin()
    const response = await GET(new NextRequest('http://localhost/x'), { params: Promise.resolve({ id: 'reg-1' }) })
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.askTshirtSize).toBe(true)
    expect(body.defaults).toEqual({ firstName: 'Chloé', lastName: 'L', birthDate: '2002-08-11' })
  })
})
