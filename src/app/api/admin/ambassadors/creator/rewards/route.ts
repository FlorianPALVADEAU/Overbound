import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/server'
import { requireAdmin } from '@/lib/auth/requireAdmin'
import type { CreatorAdminRewardsResponse } from '@/lib/ambassadors/creator/apiTypes'
import { listCreatorRewardsToHandOver } from '@/lib/ambassadors/creator/admin'

export const runtime = 'nodejs'

/** Creator rewards claimed by ambassadors and waiting for the team to hand them over. */
export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdmin(request)
    if (!auth.ok) return auth.response

    const body: CreatorAdminRewardsResponse = { rewards: await listCreatorRewardsToHandOver(supabaseAdmin()) }
    return NextResponse.json(body)
  } catch (error) {
    console.error('[admin creator rewards] unexpected error', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
