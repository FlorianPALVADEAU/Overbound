import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sendMock } = vi.hoisted(() => ({ sendMock: vi.fn() }))
vi.mock('@/lib/email/transport/transactional', () => ({ sendTransactionalEmail: sendMock }))

import { COMPANY_INFO } from '@/constants/companyInfo'
import { sendDeletionRequestEmails } from './deletionEmail'

describe('sendDeletionRequestEmails', () => {
  beforeEach(() => {
    sendMock.mockReset()
    sendMock.mockResolvedValue({ data: { id: 'm' }, error: null })
  })

  it('alerts the privacy mailbox and acknowledges the requester, both as plain text', async () => {
    await sendDeletionRequestEmails({ id: 'user-1', email: 'runner@example.com' })

    expect(sendMock).toHaveBeenCalledTimes(2)
    const [alert, acknowledgement] = sendMock.mock.calls.map(([message]) => message)
    expect(alert.to).toBe(COMPANY_INFO.emails.privacy)
    expect(alert.text).toContain('user-1')
    expect(acknowledgement.to).toBe('runner@example.com')
    expect(alert.html).toBeUndefined()
    expect(acknowledgement.html).toBeUndefined()
  })

  it('still sends the acknowledgement when the internal alert is refused', async () => {
    sendMock.mockResolvedValueOnce({ data: null, error: { name: 'MessageRejected', message: 'no' } })

    await expect(sendDeletionRequestEmails({ id: 'user-1', email: 'runner@example.com' })).resolves.toBeUndefined()
    expect(sendMock).toHaveBeenCalledTimes(2)
  })
})
