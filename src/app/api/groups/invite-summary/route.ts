import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/server'
import { parseInviteCode } from '@/lib/groups/invite'

/**
 * Public on purpose: a visitor who is not signed in sees who invites them before creating an account.
 * Exposes the group name, the captain's first name and the member count. Never an email or a last name.
 */
export async function GET(request: Request) {
  const inviteCode = parseInviteCode(new URL(request.url).searchParams.get('invite_code'))
  if (!inviteCode) {
    return NextResponse.json({ error: 'Code invalide' }, { status: 400 })
  }

  const admin = supabaseAdmin()
  const { data: group } = await admin
    .from('groups')
    .select('id, name, captain_id')
    .eq('invite_code', inviteCode)
    .maybeSingle()

  if (!group) {
    return NextResponse.json({ error: 'Code invalide' }, { status: 404 })
  }

  const [{ count }, { data: captain }] = await Promise.all([
    admin.from('group_members').select('id', { count: 'exact', head: true }).eq('group_id', group.id),
    admin.from('profiles').select('first_name').eq('id', group.captain_id).maybeSingle(),
  ])

  return NextResponse.json({
    name: group.name,
    captain_first_name: captain?.first_name ?? null,
    members_count: count ?? 0,
  })
}
