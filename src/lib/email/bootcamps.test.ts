import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sendMock, renderMock } = vi.hoisted(() => ({ sendMock: vi.fn(), renderMock: vi.fn() }))
vi.mock('@/lib/email/transport/transactional', () => ({ sendTransactionalEmail: sendMock }))
vi.mock('@/lib/email/render', () => ({ renderEmail: renderMock }))

import { sendBootcampRegistrationEmail } from './bootcamps'

describe('sendBootcampRegistrationEmail', () => {
  beforeEach(() => {
    sendMock.mockReset()
    renderMock.mockReset()
    renderMock.mockResolvedValue('<html>bootcamp</html>')
    sendMock.mockResolvedValue({ data: { id: 'm' }, error: null })
  })

  const params = {
    to: 'runner@example.com',
    firstName: 'Alex',
    bootcampTitle: 'Bootcamp du dimanche',
    startsAt: '2026-12-06T09:00:00Z',
    locationName: 'Parc',
    locationAddress: null,
  }

  it('sends the confirmation with the rendered html and the bootcamp title as subject', async () => {
    const result = await sendBootcampRegistrationEmail(params)

    expect(sendMock).toHaveBeenCalledWith({
      from: "Florian d'Overbound <no-reply@overbound-race.com>",
      to: 'runner@example.com',
      subject: 'Ta place est confirmée — Bootcamp du dimanche',
      html: '<html>bootcamp</html>',
    })
    expect(result).toEqual({ data: { id: 'm' }, error: null })
  })

  it('hands the refusal back to the caller instead of throwing', async () => {
    sendMock.mockResolvedValue({ data: null, error: { name: 'MessageRejected', message: 'no' } })

    const result = await sendBootcampRegistrationEmail(params)

    expect(result.error).toEqual({ name: 'MessageRejected', message: 'no' })
  })
})
