import { describe, expect, it } from 'vitest'
import { buildCompletionSignatureRecord, completionSubmissionSchema, needsCompletion } from './completion'

const valid = {
  participant: {
    firstName: 'Chloé',
    lastName: 'Lansardiere',
    birthDate: '2002-08-11',
    emergencyContactName: 'Marie Lansardiere',
    emergencyContactPhone: '0600000000',
    medicalInfo: '',
    healthDataConsent: false,
  },
  tshirtSize: 'M',
  signatureImage: 'data:image/png;base64,AAAA',
  disclaimer: { read: true, accepted: true, rulebookAccepted: true },
}

describe('needsCompletion', () => {
  it('is true without a purchase waiver, whatever else was signed', () => {
    expect(needsCompletion([])).toBe(true)
    expect(needsCompletion(['transfer'])).toBe(true)
  })

  it('is false once the purchase waiver exists', () => {
    expect(needsCompletion(['purchase'])).toBe(false)
  })
})

describe('completionSubmissionSchema', () => {
  it('accepts a complete submission', () => {
    expect(completionSubmissionSchema.safeParse(valid).success).toBe(true)
  })

  it('refuses a missing emergency contact', () => {
    const result = completionSubmissionSchema.safeParse({ ...valid, participant: { ...valid.participant, emergencyContactPhone: '' } })
    expect(result.success).toBe(false)
  })

  it('refuses an unchecked waiver or rulebook', () => {
    expect(completionSubmissionSchema.safeParse({ ...valid, disclaimer: { ...valid.disclaimer, accepted: false } }).success).toBe(false)
    expect(completionSubmissionSchema.safeParse({ ...valid, disclaimer: { ...valid.disclaimer, rulebookAccepted: false } }).success).toBe(false)
  })

  it('refuses an unknown T-shirt size', () => {
    expect(completionSubmissionSchema.safeParse({ ...valid, tshirtSize: 'XXXXL' }).success).toBe(false)
  })
})

describe('buildCompletionSignatureRecord', () => {
  it('stores the purchase waiver in the checkout shape, with the health data dropped without consent', () => {
    const submission = completionSubmissionSchema.parse({
      ...valid,
      participant: { ...valid.participant, medicalInfo: 'asthme', healthDataConsent: false },
    })
    const record = buildCompletionSignatureRecord(submission, {
      registrationId: 'reg-1',
      signerUserId: 'user-1',
      signerEmail: 'chloe@example.com',
      ipAddress: null,
      userAgent: null,
      now: new Date('2026-12-02T10:00:00Z'),
      document: { version: 'v1', sha256: 'abc' },
    })

    expect(record.context).toBe('purchase')
    expect(record.registration_id).toBe('reg-1')
    const data = JSON.parse(record.signature_data)
    expect(data.participant.firstName).toBe('Chloé')
    expect(data.participant.medicalInfo).toBe('')
    expect(data.completedAfterPurchase).toBe(true)
  })
})
