import { z } from 'zod'
import { CREATOR_MAX_POINTS_PER_SUBMISSION } from './program'
import { normalizeContentUrl } from './normalizeUrl'

const text = (max: number) => z.string().trim().max(max)

/** Ambassador submits a content link or a club relay. */
export const creatorSubmissionSchema = z
  .object({
    kind: z.enum(['content', 'relay']),
    url: z.string().trim().max(500).optional(),
    contact_name: text(120).optional(),
    note: text(1000).default(''),
  })
  .superRefine((value, ctx) => {
    if (value.kind === 'content') {
      if (!value.url || !normalizeContentUrl(value.url)) {
        ctx.addIssue({ code: 'custom', path: ['url'], message: 'Lien public valide requis' })
      }
    } else if (!value.contact_name) {
      ctx.addIssue({ code: 'custom', path: ['contact_name'], message: 'Nom du contact requis' })
    }
  })

/** Admin approves (0 to 3 points) or rejects a submission, always with a reason. */
export const creatorDecisionSchema = z
  .object({
    decision: z.enum(['approve', 'reject']),
    points: z.number().int().min(0).max(CREATOR_MAX_POINTS_PER_SUBMISSION).default(0),
    reason: text(1000).min(3),
    idempotency_key: z.string().uuid(),
  })
  .superRefine((value, ctx) => {
    if (value.decision === 'approve' && value.points < 1) {
      ctx.addIssue({ code: 'custom', path: ['points'], message: 'Une approbation accorde au moins 1 point' })
    }
    if (value.decision === 'reject' && value.points !== 0) {
      ctx.addIssue({ code: 'custom', path: ['points'], message: 'Un refus ne donne aucun point' })
    }
  })

/** Admin grants (or removes) creator points by hand. */
export const creatorBonusSchema = z.object({
  points: z.number().int().min(-100).max(100).refine((n) => n !== 0, 'Le nombre de points ne peut pas être nul'),
  reason: text(1000).min(3),
  idempotency_key: z.string().uuid(),
})

export type CreatorSubmissionInput = z.infer<typeof creatorSubmissionSchema>
export type CreatorDecisionInput = z.infer<typeof creatorDecisionSchema>
export type CreatorBonusInput = z.infer<typeof creatorBonusSchema>
