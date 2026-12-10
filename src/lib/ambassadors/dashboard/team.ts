import type { SupabaseClient } from '@supabase/supabase-js'

type Admin = Pick<SupabaseClient, 'from'>

export interface LoadedTeam {
  name: string
  inviteCode: string
  /** Profile ids of every member, captain included. */
  memberIds: ReadonlySet<string>
}

/** The group the ambassador captains, with its members. A group they only belong to is not their team. */
export async function loadAmbassadorTeam(admin: Admin, profileId: string): Promise<LoadedTeam | null> {
  const group = await admin.from('groups').select('id, name, invite_code').eq('captain_id', profileId).limit(1).maybeSingle()
  if (group.error) throw new Error(`[ambassador team] group: ${group.error.message}`)
  if (!group.data) return null
  const { id, name, invite_code } = group.data as { id: string; name: string; invite_code: string }

  const members = await admin.from('group_members').select('profile_id').eq('group_id', id)
  if (members.error) throw new Error(`[ambassador team] members: ${members.error.message}`)
  const memberIds = new Set((members.data as { profile_id: string }[]).map((row) => row.profile_id))
  memberIds.add(profileId)

  return { name, inviteCode: invite_code, memberIds }
}
