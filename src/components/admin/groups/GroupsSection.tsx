'use client'

import { UserAvatar } from '@/components/account/UserAvatar'
import { RefundedBadge } from '@/components/admin/ui/RefundedBadge'
import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Crown, Clock, Trash2, RefreshCw, Plus, Save } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { AdminPageHeader } from '@/components/admin/ui/AdminPageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { OperationsList, type OperationsListAction, type OperationsListColumn } from '@/components/admin/operations'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  useAdminUserSearch,
  type AdminUser,
} from '@/app/api/admin/users/usersQueries'
import { useAdminEvents, useAdminEventWaves } from '@/app/api/admin/events/eventsQueries'
import { useAdminTickets } from '@/app/api/admin/tickets/ticketsQueries'
import {
  useAdminAddGroupMember,
  useAdminCreateGroup,
  useAdminCreateGroupFromPromoCode,
  useAdminDeleteGroup,
  useAdminGroupsPage,
  useAdminGroupsPromoCodes,
  useAdminImportGroupMembersFromPromoCode,
  useAdminRemoveGroupMember,
  useAdminUpdateGroup,
  type AdminGroup,
  type AdminGroupMember,
} from '@/app/api/admin/groups/groupsQueries'
import { formatWaveStartTime } from '@/lib/openSas'
import { formatProfileName } from '@/lib/account/profile'

const formatDate = (value: string | null) =>
  value
    ? new Date(value).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })
    : '—'

const formatAnchor = (group: AdminGroup) => {
  if (group.anchor_wave_index === null || !group.anchor_start_time) return 'Non définie'
  return `Vague ${group.anchor_wave_index} (${formatWaveStartTime(group.anchor_start_time)})`
}

const formatAnchorSource = (group: AdminGroup) => {
  if (!group.anchor_initialized_by) return null
  if (group.anchor_initialized_by === 'creator') {
    const label = group.anchor_initialized_from_profile_name || 'créateur'
    return `Ancre initialisée depuis ${label} (créateur)`
  }
  if (group.anchor_initialized_by === 'member_join') {
    const label = group.anchor_initialized_from_profile_name || 'membre'
    return `Ancre initialisée depuis ${label} (membre join)`
  }
  return 'Ancre définie manuellement (admin)'
}

type UserOption = Pick<AdminUser, 'id' | 'first_name' | 'last_name' | 'email'>
const getUserLabel = (user: UserOption) => formatProfileName(user) || user.email || `Utilisateur #${user.id.slice(0, 8)}`
const getMemberLabel = (member: AdminGroupMember) =>
  formatProfileName(member) || member.email || `Utilisateur #${member.profile_id.slice(0, 8)}`

// Un utilisateur déjà membre d'un groupe porte group_id (premier groupe rejoint) : on ne le propose pas.
const MAX_USER_OPTIONS = 8
const onlyUngrouped = (users: AdminUser[]) => users.filter((user) => !user.group_id).slice(0, MAX_USER_OPTIONS)

export function GroupsSection() {
  // `?search=` deep link: the users list sends the invite code of a member's group here.
  const searchParams = useSearchParams()
  const [searchTerm, setSearchTerm] = useState(() => searchParams.get('search')?.trim() ?? '')
  const deferredSearch = useDeferredValue(searchTerm.trim())
  const [cursor, setCursor] = useState<string | null>(null)
  const [previousCursors, setPreviousCursors] = useState<string[]>([])
  const { data, isLoading, isFetching, error, refetch } = useAdminGroupsPage({
    cursor,
    limit: 50,
    query: deferredSearch || undefined,
  })
  const { data: events = [] } = useAdminEvents()
  const { data: tickets = [] } = useAdminTickets()
  const { data: promoCodesData } = useAdminGroupsPromoCodes()

  const createGroup = useAdminCreateGroup()
  const createFromPromoCode = useAdminCreateGroupFromPromoCode()
  const importFromPromoCode = useAdminImportGroupMembersFromPromoCode()
  const updateGroup = useAdminUpdateGroup()
  const deleteGroup = useAdminDeleteGroup()
  const addMember = useAdminAddGroupMember()
  const removeMember = useAdminRemoveGroupMember()

  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [createName, setCreateName] = useState('')
  const [createCaptainSearch, setCreateCaptainSearch] = useState('')
  const [createCaptainId, setCreateCaptainId] = useState('')
  const [createPromoCode, setCreatePromoCode] = useState('')

  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [editingGroup, setEditingGroup] = useState<AdminGroup | null>(null)
  const [editName, setEditName] = useState('')
  const [editCaptainId, setEditCaptainId] = useState('')
  const [editAnchorEventId, setEditAnchorEventId] = useState<string>('none')
  const [editAnchorTicketId, setEditAnchorTicketId] = useState<string>('none')
  const [editAnchorWaveIndex, setEditAnchorWaveIndex] = useState<string>('none')
  const [newMemberSearch, setNewMemberSearch] = useState('')
  const [selectedNewMemberId, setSelectedNewMemberId] = useState('')
  const [selectedPromoCodeId, setSelectedPromoCodeId] = useState('none')

  const groups = data?.groups ?? []

  useEffect(() => {
    setCursor(null)
    setPreviousCursors([])
  }, [deferredSearch])

  const createCaptainSearchTerm = createCaptainSearch.trim()
  const { data: createCaptainResults = [] } = useAdminUserSearch(createCaptainSearchTerm, createDialogOpen)
  const createCaptainCandidates = useMemo(() => onlyUngrouped(createCaptainResults), [createCaptainResults])

  // Capitaine possible au montage : seulement les membres du groupe en cours d'édition.
  const editableCaptainCandidates = useMemo<UserOption[]>(
    () => (editingGroup?.members ?? []).map((member) => ({
      id: member.profile_id,
      first_name: member.first_name,
      last_name: member.last_name,
      email: member.email,
    })),
    [editingGroup]
  )

  const newMemberSearchTerm = newMemberSearch.trim()
  const { data: newMemberResults = [] } = useAdminUserSearch(newMemberSearchTerm, Boolean(editingGroup))
  const addMemberCandidates = useMemo(() => onlyUngrouped(newMemberResults), [newMemberResults])


  const anchorTickets = useMemo(
    () => tickets.filter((ticket) =>
      ticket.event_id === editAnchorEventId && ticket.operations_config?.departure_mode === 'wave'),
    [tickets, editAnchorEventId],
  )
  const { data: editAnchorWaves = [] } = useAdminEventWaves(
    editAnchorEventId !== 'none' ? editAnchorEventId : null,
    editAnchorTicketId !== 'none' ? editAnchorTicketId : null,
  )

  useEffect(() => {
    if (!editingGroup) return
    setEditName(editingGroup.name)
    setEditCaptainId(editingGroup.captain_id)
    setEditAnchorEventId(editingGroup.anchor_event_id ?? 'none')
    setEditAnchorTicketId('none')
    setEditAnchorWaveIndex(editingGroup.anchor_wave_index !== null ? String(editingGroup.anchor_wave_index) : 'none')
    setNewMemberSearch('')
    setSelectedNewMemberId('')
    setSelectedPromoCodeId('none')
  }, [editingGroup])

  const handleCreate = async () => {
    if (!createName.trim() || !createCaptainId) return
    await createGroup.mutateAsync({ name: createName.trim(), captain_profile_id: createCaptainId }).catch(() => {})
    setCreateDialogOpen(false)
    setCreateName('')
    setCreateCaptainSearch('')
    setCreateCaptainId('')
    setCreatePromoCode('')
  }

  const handleCreateFromPromoCode = async () => {
    if (!createName.trim() || !createPromoCode.trim() || !createCaptainId) return
    await createFromPromoCode
      .mutateAsync({
        name: createName.trim(),
        promotional_code: createPromoCode.trim().toUpperCase(),
        captain_profile_id: createCaptainId,
      })
      .catch(() => {})
    setCreateDialogOpen(false)
    setCreateName('')
    setCreateCaptainSearch('')
    setCreateCaptainId('')
    setCreatePromoCode('')
  }

  const handleOpenEdit = (group: AdminGroup) => {
    setEditingGroup(group)
    setEditDialogOpen(true)
  }

  const handleSaveEdit = async () => {
    if (!editingGroup || !editName.trim() || !editCaptainId) return

    const payload: {
      id: string
      name: string
      captain_id: string
      anchor_event_id?: string | null
      anchor_ticket_id?: string | null
      anchor_wave_index?: number | null
    } = {
      id: editingGroup.id,
      name: editName.trim(),
      captain_id: editCaptainId,
    }

    if (editAnchorEventId === 'none') {
      payload.anchor_event_id = null
      payload.anchor_wave_index = null
      payload.anchor_ticket_id = null
    } else if (editAnchorWaveIndex !== 'none') {
      payload.anchor_event_id = editAnchorEventId
      payload.anchor_ticket_id = editAnchorTicketId
      payload.anchor_wave_index = Number(editAnchorWaveIndex)
    }

    await updateGroup.mutateAsync(payload).catch(() => {})
  }

  const handleImportFromPromo = async () => {
    if (!editingGroup || selectedPromoCodeId === 'none') return
    const selectedCode = promoCodesData?.codes.find((code) => code.id === selectedPromoCodeId)
    if (!selectedCode) return
    await importFromPromoCode
      .mutateAsync({ id: editingGroup.id, promotional_code: selectedCode.code })
      .catch(() => {})
  }

  const handleAddMember = async () => {
    if (!editingGroup || !selectedNewMemberId) return
    await addMember.mutateAsync({ id: editingGroup.id, profile_id: selectedNewMemberId }).catch(() => {})
    setSelectedNewMemberId('')
    setNewMemberSearch('')
  }

  const handleRemoveMember = async (group: AdminGroup, profileId: string) => {
    if (!confirm('Exclure ce membre du groupe ?')) return
    await removeMember.mutateAsync({ id: group.id, profileId }).catch(() => {})
  }

  const handleDelete = async (group: AdminGroup) => {
    if (!confirm(`Supprimer le groupe "${group.name}" ?`)) return
    await deleteGroup.mutateAsync(group.id).catch(() => {})
  }

  const anyPending =
    createGroup.isPending ||
    createFromPromoCode.isPending ||
    importFromPromoCode.isPending ||
    updateGroup.isPending ||
    deleteGroup.isPending ||
    addMember.isPending ||
    removeMember.isPending

  const errorMessage =
    (error as Error | null)?.message ||
    createGroup.error?.message ||
    createFromPromoCode.error?.message ||
    importFromPromoCode.error?.message ||
    updateGroup.error?.message ||
    deleteGroup.error?.message ||
    addMember.error?.message ||
    removeMember.error?.message ||
    null

  const columns = useMemo<OperationsListColumn<AdminGroup>[]>(() => [
    {
      id: 'group',
      header: 'Groupe',
      cell: (group) => <div className="min-w-0"><p className="truncate font-medium">{group.name}</p><p className="truncate font-mono text-xs text-muted-foreground">{group.invite_code}</p></div>,
    },
    {
      id: 'captain',
      header: 'Capitaine',
      cell: (group) => {
        const captain = group.members.find((member) => member.profile_id === group.captain_id)
        return <span className="flex min-w-0 items-center gap-2"><Crown className="h-4 w-4 shrink-0 text-warning" /><span className="truncate">{captain ? getMemberLabel(captain) : '—'}</span></span>
      },
    },
    { id: 'members', header: 'Membres', cell: (group) => (group.guest_tickets.length > 0 ? `${group.members.length} (+${group.guest_tickets.length} invités)` : group.members.length) },
    {
      id: 'anchor',
      header: 'Vague ancre',
      cell: (group) => <div className="space-y-1"><p>{formatAnchor(group)}</p>{formatAnchorSource(group) ? <p className="text-xs text-muted-foreground">{formatAnchorSource(group)}</p> : null}</div>,
    },
    { id: 'created', header: 'Créé le', cell: (group) => formatDate(group.created_at), hiddenByDefault: true },
  ], [])

  const rowActions: OperationsListAction<AdminGroup>[] = [
    { id: 'edit', label: 'Modifier', onSelect: handleOpenEdit },
    { id: 'delete', label: 'Supprimer', destructive: true, disabled: () => deleteGroup.isPending, onSelect: handleDelete },
  ]

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{(error as Error).message || 'Impossible de charger les groupes.'}</AlertDescription>
      </Alert>
    )
  }

  return (
    <>
      <AdminPageHeader eyebrow="Communauté" title="Groupes" description="Packs entreprise, capitaines, membres et ancrage de vague." />
    <Card variant="info">
      <CardContent className="min-w-0 space-y-4 p-4 md:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-sm text-muted-foreground">{data?.page.totalCount ?? 0} groupe{(data?.page.totalCount ?? 0) > 1 ? 's' : ''}.</p>
          </div>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <Button className="min-w-0 flex-1 sm:flex-none" size="sm" onClick={() => setCreateDialogOpen(true)}>
              <Plus className="mr-2 h-4 w-4" />Créer un groupe
            </Button>
            {isFetching ? <Clock className="h-4 w-4 animate-spin text-muted-foreground" /> : null}
            <Button className="min-w-0 flex-1 sm:flex-none" variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className="mr-2 h-4 w-4" />Rafraîchir
            </Button>
          </div>
        </div>

        {errorMessage ? (
          <Alert variant="destructive"><AlertDescription>{errorMessage}</AlertDescription></Alert>
        ) : null}

        <OperationsList
          data={{ items: groups, nextCursor: data?.page.nextCursor ?? null, total: data?.page.totalCount }}
          status={isLoading && !data ? 'loading' : isFetching ? 'stale' : 'idle'}
          onRetry={() => refetch()}
          getItemId={(group) => group.id}
          columns={columns}
          rowActions={rowActions}
          search={searchTerm}
          searchPlaceholder="Rechercher un groupe ou un code…"
          onSearchChange={setSearchTerm}
          pagination={{ cursor, previousCursors, nextCursor: data?.page.nextCursor ?? null, total: data?.page.totalCount, limit: 50 }}
          onPaginationChange={({ cursor: nextCursor, previousCursors: nextPrevious }) => { setCursor(nextCursor); setPreviousCursors(nextPrevious) }}
          itemLabel="groupe"
        />
      </CardContent>

      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="sm:max-w-[620px] max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Créer un groupe</DialogTitle>
            <DialogDescription>Sélectionne explicitement le capitaine.</DialogDescription>
          </DialogHeader>
          <div className="min-w-0 space-y-4">
            <div className="space-y-2">
              <Label>Nom du groupe</Label>
              <Input value={createName} onChange={(event) => setCreateName(event.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Capitaine</Label>
              <Input value={createCaptainSearch} onChange={(event) => setCreateCaptainSearch(event.target.value)} placeholder="Rechercher un utilisateur" />
              <div className="max-h-44 overflow-auto rounded-md border">
                {createCaptainCandidates.length === 0 ? <p className="p-3 text-sm text-muted-foreground">Aucun utilisateur disponible.</p> : null}
                {createCaptainCandidates.map((user) => (
                  <button key={user.id} type="button" onClick={() => setCreateCaptainId(user.id)} className={`w-full px-3 py-2 text-left text-sm hover:bg-muted ${createCaptainId === user.id ? 'bg-muted' : ''}`}>
                    <p className="truncate">{getUserLabel(user)}</p>
                    {user.email ? <p className="truncate text-xs text-muted-foreground">{user.email}</p> : null}
                  </button>
                ))}
              </div>
            </div>
            <div className="rounded-md border p-3 space-y-2">
              <p className="text-sm font-medium">Créer depuis code promo ambassadeur</p>
              <Input value={createPromoCode} onChange={(event) => setCreatePromoCode(event.target.value.toUpperCase())} className="font-mono uppercase" />
              <Button className="w-full sm:w-auto" variant="outline" onClick={handleCreateFromPromoCode} disabled={!createName.trim() || !createCaptainId || !createPromoCode.trim() || createFromPromoCode.isPending}>
                {createFromPromoCode.isPending ? 'Création…' : 'Créer depuis ce code promo'}
              </Button>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateDialogOpen(false)}>Annuler</Button>
            <Button onClick={handleCreate} disabled={!createName.trim() || !createCaptainId || createGroup.isPending}>{createGroup.isPending ? 'Création…' : 'Créer'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="sm:max-w-[760px] max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Modifier le groupe</DialogTitle>
            <DialogDescription>Infos, capitaine, membres, SAS et import promo.</DialogDescription>
          </DialogHeader>

          <div className="min-w-0 space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Nom du groupe</Label>
                <Input value={editName} onChange={(event) => setEditName(event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Capitaine</Label>
                <Select value={editCaptainId} onValueChange={setEditCaptainId}>
                    <SelectTrigger className="min-w-0"><SelectValue className="truncate" placeholder="Choisir le capitaine" /></SelectTrigger>
                  <SelectContent>
                    {editableCaptainCandidates.map((user) => <SelectItem key={user.id} value={user.id}>{getUserLabel(user)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="rounded-md border p-3 space-y-3">
              <p className="text-sm font-medium">Forcer le SAS de départ</p>
              {editingGroup && formatAnchorSource(editingGroup) ? (
                <p className="text-xs text-muted-foreground">{formatAnchorSource(editingGroup)}</p>
              ) : null}
              <div className="grid gap-3 md:grid-cols-3">
                <div className="space-y-2">
                  <Label>Événement</Label>
                  <Select value={editAnchorEventId} onValueChange={(value) => { setEditAnchorEventId(value); setEditAnchorTicketId('none'); setEditAnchorWaveIndex('none') }}>
                    <SelectTrigger className="min-w-0"><SelectValue className="truncate" placeholder="Aucune ancre" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Aucune ancre</SelectItem>
                      {events.map((event) => <SelectItem key={event.id} value={event.id}>{event.title}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Billet SAS</Label>
                  <Select value={editAnchorTicketId} onValueChange={(value) => { setEditAnchorTicketId(value); setEditAnchorWaveIndex('none') }} disabled={editAnchorEventId === 'none'}>
                    <SelectTrigger className="min-w-0"><SelectValue className="truncate" placeholder="Choisir un billet" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Choisir un billet</SelectItem>
                      {anchorTickets.map((ticket) => <SelectItem key={ticket.id} value={ticket.id}>{ticket.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Vague</Label>
                  <Select value={editAnchorWaveIndex} onValueChange={setEditAnchorWaveIndex} disabled={editAnchorTicketId === 'none'}>
                    <SelectTrigger className="min-w-0"><SelectValue className="truncate" placeholder="Choisir une vague" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Aucune vague</SelectItem>
                      {editAnchorWaves.map((wave) => <SelectItem key={wave.wave_index} value={String(wave.wave_index)}>Vague {wave.wave_index} - {formatWaveStartTime(wave.start_time)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <div className="rounded-md border p-3 space-y-3">
              <p className="text-sm font-medium">Importer des membres depuis un code promo</p>
              <Select value={selectedPromoCodeId} onValueChange={setSelectedPromoCodeId}>
                <SelectTrigger className="min-w-0"><SelectValue className="truncate" placeholder="Sélectionner un code promo" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Aucun</SelectItem>
                  {(promoCodesData?.codes ?? []).map((code) => (
                    <SelectItem key={code.id} value={code.id}>
                      {code.code}{code.name ? ` - ${code.name}` : ''}{code.is_active ? '' : ' (inactif)'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button className="w-full sm:w-auto" onClick={handleImportFromPromo} disabled={selectedPromoCodeId === 'none' || importFromPromoCode.isPending}>
                {importFromPromoCode.isPending ? 'Import…' : 'Importer les membres du code promo'}
              </Button>
            </div>

            <div className="rounded-md border p-3 space-y-3">
              <p className="text-sm font-medium">Ajouter un membre manuellement</p>
              <Input value={newMemberSearch} onChange={(event) => setNewMemberSearch(event.target.value)} placeholder="Rechercher un utilisateur" />
              <div className="max-h-40 overflow-auto rounded-md border">
                {addMemberCandidates.map((user) => (
                  <button key={user.id} type="button" onClick={() => setSelectedNewMemberId(user.id)} className={`w-full px-3 py-2 text-left text-sm hover:bg-muted ${selectedNewMemberId === user.id ? 'bg-muted' : ''}`}>
                    <p className="truncate">{getUserLabel(user)}</p>
                    {user.email ? <p className="truncate text-xs text-muted-foreground">{user.email}</p> : null}
                  </button>
                ))}
              </div>
              <Button className="w-full sm:w-auto" onClick={handleAddMember} disabled={!selectedNewMemberId || addMember.isPending}>{addMember.isPending ? 'Ajout…' : 'Ajouter au groupe'}</Button>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium">Membres actuels</p>
              {(editingGroup?.members ?? []).map((member) => {
                const isCaptain = member.profile_id === editingGroup?.captain_id
                return (
                  <div key={member.id} className="flex min-w-0 items-center justify-between gap-2 rounded-md border p-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <UserAvatar src={member.avatar_url} name={formatProfileName(member)} email={member.email} className="size-9 shrink-0" />
                      <div className="min-w-0">
                        <p className="flex min-w-0 items-center gap-2 text-sm font-medium">
                          <span className="truncate">{getMemberLabel(member)}</span>
                          <RefundedBadge cancelledAt={member.refunded_at} />
                        </p>
                        <p className="text-xs text-muted-foreground">{member.email ?? `Utilisateur #${member.profile_id.slice(0, 8)}`}</p>
                      </div>
                    </div>
                    {isCaptain ? (
                      <span className="text-xs text-warning flex items-center gap-1"><Crown className="h-3.5 w-3.5" />Capitaine</span>
                    ) : (
                      <Button className="shrink-0" size="sm" variant="ghost" onClick={() => editingGroup && handleRemoveMember(editingGroup, member.profile_id)} disabled={removeMember.isPending}><Trash2 className="mr-1.5 h-4 w-4" />Exclure</Button>
                    )}
                  </div>
                )
              })}
            </div>

            {(editingGroup?.guest_tickets ?? []).length > 0 ? (
              <div className="space-y-2">
                <p className="text-sm font-medium">Invités sans compte ({editingGroup?.guest_tickets.length})</p>
                {(editingGroup?.guest_tickets ?? []).map((ticket) => {
                  const owner = editingGroup?.members.find((member) => member.profile_id === ticket.owner_profile_id)
                  return (
                    <div key={ticket.registration_id} className="min-w-0 rounded-md border p-3">
                      <p className="truncate text-sm font-medium">{ticket.email}</p>
                      <p className="text-xs text-muted-foreground">
                        Billet pris par {owner ? getMemberLabel(owner) : 'un membre'}
                        {ticket.bib_number !== null ? ` · dossard ${ticket.bib_number}` : ''}
                      </p>
                    </div>
                  )
                })}
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialogOpen(false)}>Fermer</Button>
            <Button onClick={handleSaveEdit} disabled={!editName.trim() || !editCaptainId || anyPending}><Save className="mr-2 h-4 w-4" />{updateGroup.isPending ? 'Enregistrement…' : 'Enregistrer'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
    </>
  )
}

export default GroupsSection
