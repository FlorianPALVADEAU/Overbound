import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/server'
import { requireAdmin } from '@/lib/auth/requireAdmin'
import { loadCurrentSeason } from '@/lib/ambassadors/season'
import { loadCreatorDashboard } from '@/lib/ambassadors/creator/loadCreatorDashboard'

export const runtime = 'nodejs'

/** The creator block of one ambassador, as the ambassador sees it (admin sheet). */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdmin(request)
    if (!auth.ok) return auth.response

    const { id } = await params
    const admin = supabaseAdmin()
    const { data: ambassador, error } = await admin.from('ambassadors').select('id').eq('id', id).maybeSingle()
    if (error) throw error
    if (!ambassador) return NextResponse.json({ error: 'Ambassadeur introuvable.' }, { status: 404 })

    const season = await loadCurrentSeason(admin)
    return NextResponse.json(await loadCreatorDashboard(admin, id, season))
  } catch (error) {
    console.error('[admin creator dashboard] unexpected error', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
