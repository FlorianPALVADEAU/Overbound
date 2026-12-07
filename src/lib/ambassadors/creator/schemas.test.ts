import { describe, expect, it } from 'vitest'
import { creatorBonusSchema, creatorDecisionSchema, creatorSubmissionSchema } from './schemas'

const key = '3b241101-e2bb-4255-8caf-4136c566a962'

describe('creatorSubmissionSchema', () => {
  it('accepts a content link', () => {
    expect(creatorSubmissionSchema.safeParse({ kind: 'content', url: 'https://instagram.com/reel/abc' }).success).toBe(true)
  })
  it('accepts a relay with a contact name', () => {
    expect(creatorSubmissionSchema.safeParse({ kind: 'relay', contact_name: 'Club Athlé 78' }).success).toBe(true)
  })
  it('rejects content without a valid link', () => {
    expect(creatorSubmissionSchema.safeParse({ kind: 'content' }).success).toBe(false)
    expect(creatorSubmissionSchema.safeParse({ kind: 'content', url: 'javascript:alert(1)' }).success).toBe(false)
  })
  it('rejects a relay without contact', () => {
    expect(creatorSubmissionSchema.safeParse({ kind: 'relay' }).success).toBe(false)
  })
})

describe('creatorDecisionSchema', () => {
  it('approves with 1 to 3 points and a reason', () => {
    expect(creatorDecisionSchema.safeParse({ decision: 'approve', points: 3, reason: 'Vidéo virale', idempotency_key: key }).success).toBe(true)
  })
  it('rejects 4 points, approval without points, reject with points, missing reason', () => {
    expect(creatorDecisionSchema.safeParse({ decision: 'approve', points: 4, reason: 'ok ok', idempotency_key: key }).success).toBe(false)
    expect(creatorDecisionSchema.safeParse({ decision: 'approve', points: 0, reason: 'ok ok', idempotency_key: key }).success).toBe(false)
    expect(creatorDecisionSchema.safeParse({ decision: 'reject', points: 1, reason: 'non', idempotency_key: key }).success).toBe(false)
    expect(creatorDecisionSchema.safeParse({ decision: 'reject', reason: '', idempotency_key: key }).success).toBe(false)
  })
})

describe('creatorBonusSchema', () => {
  it('accepts a positive or negative adjustment with a reason', () => {
    expect(creatorBonusSchema.safeParse({ points: 2, reason: 'Coup de pouce', idempotency_key: key }).success).toBe(true)
    expect(creatorBonusSchema.safeParse({ points: -1, reason: 'Correction', idempotency_key: key }).success).toBe(true)
  })
  it('rejects zero points, no reason or a bad key', () => {
    expect(creatorBonusSchema.safeParse({ points: 0, reason: 'zéro', idempotency_key: key }).success).toBe(false)
    expect(creatorBonusSchema.safeParse({ points: 1, reason: '', idempotency_key: key }).success).toBe(false)
    expect(creatorBonusSchema.safeParse({ points: 1, reason: 'ok ok', idempotency_key: 'x' }).success).toBe(false)
  })
})
