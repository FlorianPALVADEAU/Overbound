import { NextResponse } from 'next/server'
import { loadCurrentSeason } from '@/lib/ambassadors/season'
import { loadCreatorDashboard } from '@/lib/ambassadors/creator/loadCreatorDashboard'
import { resolveCreatorAmbassador } from '@/lib/ambassadors/creator/resolveCreatorAmbassador'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  try {
    const viewAs = new URL(request.url).searchParams.get('view_as')
    const auth = await resolveCreatorAmbassador({ viewAs })
    if (!auth.ok) return auth.response

    const { admin, ambassadorId } = auth.session
    const season = await loadCurrentSeason(admin)
    return NextResponse.json(await loadCreatorDashboard(admin, ambassadorId, season))
  } catch (error) {
    console.error('[creator dashboard] unexpected error', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
