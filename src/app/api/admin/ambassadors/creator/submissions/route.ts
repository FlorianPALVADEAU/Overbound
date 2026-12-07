import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { supabaseAdmin } from '@/lib/supabase/server'
import { requireAdmin } from '@/lib/auth/requireAdmin'
import type { CreatorAdminSubmissionsResponse } from '@/lib/ambassadors/creator/apiTypes'
import { listCreatorSubmissions } from '@/lib/ambassadors/creator/admin'

export const runtime = 'nodejs'

const querySchema = z.object({ status: z.enum(['pending', 'approved', 'rejected']).default('pending') })

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdmin(request)
    if (!auth.ok) return auth.response

    const parsed = querySchema.safeParse({ status: new URL(request.url).searchParams.get('status') ?? undefined })
    if (!parsed.success) return NextResponse.json({ error: 'Statut invalide' }, { status: 400 })

    const submissions = await listCreatorSubmissions(supabaseAdmin(), { status: parsed.data.status })
    const body: CreatorAdminSubmissionsResponse = { submissions }
    return NextResponse.json(body)
  } catch (error) {
    console.error('[admin creator submissions] unexpected error', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}
