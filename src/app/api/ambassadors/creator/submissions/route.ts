import { NextRequest, NextResponse } from 'next/server'
import { loadCurrentSeason } from '@/lib/ambassadors/season'
import { creatorSubmissionSchema } from '@/lib/ambassadors/creator/schemas'
import { submitCreatorContribution } from '@/lib/ambassadors/creator/submissions'
import { resolveCreatorAmbassador } from '@/lib/ambassadors/creator/resolveCreatorAmbassador'
import { sendCreatorSubmissionTeamEmail } from '@/lib/ambassadors/creator/emails'
import { formatProfileName } from '@/lib/account/profile'

export const runtime = 'nodejs'

const FAILURES = {
  DUPLICATE: { status: 409, error: 'Tu as déjà envoyé ce lien.' },
  INVALID_URL: { status: 400, error: 'Lien public valide requis.' },
} as const

export async function POST(request: NextRequest) {
  try {
    const parsed = creatorSubmissionSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) {
      return NextResponse.json({ error: 'Données invalides', details: parsed.error.issues }, { status: 400 })
    }

    const auth = await resolveCreatorAmbassador()
    if (!auth.ok) return auth.response

    const { admin, ambassadorId, userId, email, profile } = auth.session
    const { season } = await loadCurrentSeason(admin)
    const result = await submitCreatorContribution(admin, { ambassadorId, programYear: season, input: parsed.data })
    if (!result.ok) {
      const failure = FAILURES[result.reason]
      return NextResponse.json({ error: failure.error }, { status: failure.status })
    }
    // The submission is saved: a mail failure must not make the ambassador send it again.
    try {
      await sendCreatorSubmissionTeamEmail({
        ambassador: { ambassadorId, name: formatProfileName(profile) || email || userId, email: email ?? 'email_inconnu' },
        submission: result.submission,
      })
    } catch (emailError) {
      console.error('[creator submissions] team email error', emailError)
    }
    return NextResponse.json({ submission: result.submission }, { status: 201 })
  } catch (error) {
    console.error('[creator submissions] unexpected error', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
