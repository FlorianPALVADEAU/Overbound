import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { supabaseAdmin } from '@/lib/supabase/server'
import { withRequestLogging } from '@/lib/logging/adminRequestLogger'
import { requireAdmin } from '@/lib/auth/requireAdmin'
import { fulfilCreatorReward, type FulfilFailure } from '@/lib/ambassadors/creator/admin'

export const runtime = 'nodejs'

const bodySchema = z.object({ status: z.literal('fulfilled') })

const FAILURES: Record<FulfilFailure, { status: number; error: string }> = {
  NOT_FOUND: { status: 404, error: 'Récompense introuvable.' },
  NOT_CLAIMED: { status: 409, error: 'Seule une récompense réclamée peut être marquée remise.' },
}

async function handlePatch(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdmin(request)
    if (!auth.ok) return auth.response

    const { id } = await params
    if (!bodySchema.safeParse(await request.json().catch(() => null)).success) {
      return NextResponse.json({ error: 'Données invalides' }, { status: 400 })
    }

    const result = await fulfilCreatorReward(supabaseAdmin(), { rewardId: id })
    if (!result.ok) {
      const failure = FAILURES[result.reason]
      return NextResponse.json({ error: failure.error }, { status: failure.status })
    }
    return NextResponse.json({ reward: result.reward })
  } catch (error) {
    console.error('[admin creator reward] unexpected error', error)
    return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 })
  }
}

export const PATCH = withRequestLogging(handlePatch, { actionType: 'Remise récompense créateur admin' })
