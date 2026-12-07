import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createSupabaseServer, supabaseAdmin } from '@/lib/supabase/server'
import { hasAmbassadorAccess } from '@/lib/ambassadors/access'

export interface CreatorSession {
  userId: string
  email: string | null
  profile: { first_name?: string | null; last_name?: string | null } | null
  ambassadorId: string
  admin: SupabaseClient
}

export type CreatorSessionResult = { ok: true; session: CreatorSession } | { ok: false; response: NextResponse }

const fail = (error: string, status: number): CreatorSessionResult => ({ ok: false, response: NextResponse.json({ error }, { status }) })

/**
 * The signed-in ambassador for the creator routes. `viewAs` (an ambassador id) is admin-only and
 * lets the team see a dashboard as that ambassador, like the sales dashboard does.
 */
export async function resolveCreatorAmbassador(options: { viewAs?: string | null } = {}): Promise<CreatorSessionResult> {
  const supabase = await createSupabaseServer()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return fail('Non authentifié', 401)

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, role, first_name, last_name')
    .eq('id', user.id)
    .maybeSingle()
  if (profileError) {
    console.error('[creator] profile error', profileError)
    return fail('Erreur profil', 500)
  }

  const role = profile?.role ?? null
  if (options.viewAs && role !== 'admin') return fail('Accès refusé', 403)
  if (!options.viewAs && !hasAmbassadorAccess({ role, email: user.email ?? null })) return fail('Accès refusé', 403)

  const admin = supabaseAdmin()
  const query = admin.from('ambassadors').select('id').eq('is_active', true)
  const { data: ambassador, error } = await (options.viewAs ? query.eq('id', options.viewAs) : query.eq('profile_id', user.id)).maybeSingle()
  if (error) {
    console.error('[creator] ambassador error', error)
    return fail('Erreur ambassadeur', 500)
  }
  if (!ambassador) return fail('Ambassadeur introuvable.', 404)

  return { ok: true, session: { userId: user.id, email: user.email ?? null, profile: profile ?? null, ambassadorId: ambassador.id, admin } }
}
