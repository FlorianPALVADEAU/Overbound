import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { supabaseAdminMock, requireAdminOrganizationMock } = vi.hoisted(() => ({
  supabaseAdminMock: vi.fn(),
  requireAdminOrganizationMock: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({ supabaseAdmin: supabaseAdminMock }))
vi.mock('@/lib/auth/requireAdminOrganization', () => ({ requireAdminOrganization: requireAdminOrganizationMock }))

import { POST } from './route'

const EVENT_ID = '56e08f7d-24c3-44be-b123-4f034c669909'
const REG_ID = '0d0272d2-647c-4b7b-8c68-3c9a3ecb99d9'
const COMMAND_ID = '7d0272d2-647c-4b7b-8c68-3c9a3ecb99d9'

const validBody = {
  commandId: COMMAND_ID,
  waveIndex: 7,
  reason: 'Demande du participant',
  expectedWaveIndex: 1,
  expectedStartTime: '2027-04-24T10:00:00Z',
}

const adminMock = (rpc: ReturnType<typeof vi.fn>, eventDate = '2027-04-24T08:00:00Z') => ({
  from: vi.fn(() => ({
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: eventDate ? { date: eventDate } : null, error: null }),
  })),
  rpc,
})

const call = (body: unknown) => POST(
  new Request('http://localhost', { method: 'POST', body: JSON.stringify(body) }) as never,
  { params: Promise.resolve({ id: EVENT_ID, registrationId: REG_ID }) },
)

describe('POST wave change confirm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.setSystemTime(new Date('2027-04-01T10:00:00.000Z'))
    requireAdminOrganizationMock.mockResolvedValue({ ok: true, user: { id: 'admin-1' }, organizationId: 'org-1', role: 'owner' })
  })
  afterEach(() => vi.useRealTimers())

  it('calls the transactional RPC with actor, reason and expected state', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { status: 'SUCCEEDED', waveIndex: 7 }, error: null })
    supabaseAdminMock.mockReturnValue(adminMock(rpc))

    const response = await call(validBody)

    expect(response.status).toBe(200)
    expect(rpc).toHaveBeenCalledWith('admin_confirm_wave_change', expect.objectContaining({
      p_organization_id: 'org-1',
      p_event_id: EVENT_ID,
      p_registration_id: REG_ID,
      p_target_wave_index: 7,
      p_command_id: COMMAND_ID,
      p_actor_id: 'admin-1',
      p_reason: 'Demande du participant',
      p_expected_wave_index: 1,
    }))
  })

  it('rejects a missing reason before any database call', async () => {
    const rpc = vi.fn()
    supabaseAdminMock.mockReturnValue(adminMock(rpc))

    const response = await call({ ...validBody, reason: '   ' })

    expect(response.status).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('blocks the correction from D-1 without calling the RPC', async () => {
    vi.setSystemTime(new Date('2027-04-23T10:00:00.000Z'))
    const rpc = vi.fn()
    supabaseAdminMock.mockReturnValue(adminMock(rpc))

    const response = await call(validBody)

    expect(response.status).toBe(422)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('returns 409 when the registration changed since the preview', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: '40001', message: 'Registration changed since preview' } })
    supabaseAdminMock.mockReturnValue(adminMock(rpc))

    const response = await call(validBody)

    expect(response.status).toBe(409)
  })

  it('returns 422 when the wave is full or the group anchor applies', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: '22023', message: 'This wave is full or closed' } })
    supabaseAdminMock.mockReturnValue(adminMock(rpc))

    const response = await call(validBody)

    expect(response.status).toBe(422)
  })

  it('hides internal error details on unexpected failures', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: 'XX000', message: 'secret internals' } })
    supabaseAdminMock.mockReturnValue(adminMock(rpc))
    vi.spyOn(console, 'error').mockImplementation(() => {})

    const response = await call(validBody)
    const json = await response.json()

    expect(response.status).toBe(500)
    expect(JSON.stringify(json)).not.toContain('secret internals')
  })
})
