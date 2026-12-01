import { z } from 'zod'
import { keepHealthDataWithConsent } from '@/lib/legal/healthData'
import type { SignedDocumentReference } from '@/lib/legal/waiverDocument'
import { isTshirtSize } from '@/lib/tshirtOffer'
import { isAdultAt } from '@/lib/tickets/transferClaim'

const requiredText = (max: number) => z.string().trim().min(1).max(max)

/**
 * A registration can exist without its waiver: rebuilt by the organizer after a failure that lost the
 * checkout data (2026-12-01). The holder then completes it from their account: identity, emergency
 * contact, signed waiver, T-shirt size. Same data and same stored shape as the checkout.
 */
export const completionSubmissionSchema = z.object({
  participant: z.object({
    firstName: requiredText(100),
    lastName: requiredText(100),
    birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    emergencyContactName: requiredText(150),
    emergencyContactPhone: requiredText(40),
    medicalInfo: z.string().trim().max(1000).default(''),
    healthDataConsent: z.boolean().default(false),
  }),
  tshirtSize: z.string().refine(isTshirtSize).optional(),
  signatureImage: z.string().min(1).max(2_000_000),
  signatureMetadata: z.object({ regulationVersion: z.string().optional(), signedAt: z.string().optional() }).default({}),
  disclaimer: z.object({
    read: z.literal(true),
    accepted: z.literal(true),
    rulebookAccepted: z.literal(true),
  }),
})

export type CompletionSubmission = z.infer<typeof completionSubmissionSchema>

/** `purchase` is the context of the waiver signed at checkout: its absence is what "to complete" means. */
export const needsCompletion = (signatureContexts: ReadonlyArray<string | null | undefined>): boolean =>
  !signatureContexts.includes('purchase')

export const isCompletionAdult = (birthDate: string, now: Date) => isAdultAt(birthDate, now)

interface CompletionSignatureContext {
  registrationId: string
  signerUserId: string
  signerEmail: string | null | undefined
  ipAddress: string | null
  userAgent: string | null
  now: Date
  document: SignedDocumentReference
}

/** Same `signature_data` shape as the checkout (read back by parseParticipantFromSignature). */
export const buildCompletionSignatureRecord = (submission: CompletionSubmission, context: CompletionSignatureContext) => ({
  registration_id: context.registrationId,
  context: 'purchase' as const,
  signer_user_id: context.signerUserId,
  regulation_version: context.document.version,
  signed_at: context.now.toISOString(),
  ip_address: context.ipAddress,
  user_agent: context.userAgent,
  signature_data: JSON.stringify({
    imageDataUrl: submission.signatureImage,
    signer: { userId: context.signerUserId, email: context.signerEmail ?? null },
    participant: {
      ...submission.participant,
      medicalInfo: keepHealthDataWithConsent(submission.participant.medicalInfo, submission.participant.healthDataConsent),
      email: context.signerEmail ?? '',
    },
    disclaimer: submission.disclaimer,
    document: context.document,
    completedAfterPurchase: true,
  }),
})
