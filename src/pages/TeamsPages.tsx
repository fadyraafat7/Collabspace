import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Crown, Pencil, Plus, Trash2, UserPlus, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { CheckList, Input, Select, Textarea } from '@/components/ui/Form'
import { ConfirmDialog, Modal, ModalActions } from '@/components/ui/Modal'
import { Avatar, AvatarStack, Badge, Card, CardHeader, EmptyState, PageHeader, QueryState, SearchInput, Table } from '@/components/ui/Misc'
import { useDebounced, useDocumentTitle, useMut } from '@/lib/hooks'
import { useUserOptions } from '@/lib/options'
import { teamsApi } from '@/lib/services'
import { useCanManage } from '@/context/AuthContext'
import { formatDate, num, textOf } from '@/lib/utils'
import type { ID, Team } from '@/types'

function TeamFormModal({ open, onClose, team }: { open: boolean; onClose: () => void; team?: Team | null }) {
  return (
    <Modal open={open} onClose={onClose} title={team ? 'Edit team' : 'New team'} size="sm">
      <TeamForm key={team?.id ?? 'new'} onClose={onClose} team={team} />
    </Modal>
  )
}

function TeamForm({ onClose, team }: { onClose: () => void; team?: Team | null }) {
  const users = useUserOptions(!team)
  const [name, setName] = useState(team?.name ?? '')
  const [description, setDescription] = useState(team?.description ?? '')
  const [members, setMembers] = useState<ID[]>([])
  const save = useMut(
    () =>
      team
        ? teamsApi.update(team.id, { name, description })
        : teamsApi.create({ name, description, members: members.map((user_id) => ({ user_id })) }),
    {
      invalidate: [['teams'], ['team'], ['options', 'teams'], ['dashboard']],
      success: team ? 'Team updated' : 'Team created',
      onSuccess: onClose,
      silent: true,
    },
  )
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    save.mutate()
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Input label="Team name" required value={name} onChange={(e) => setName(e.target.value)} error={save.fieldErrors.name} placeholder="e.g. Frontend" />
      <Textarea label="Description" value={description} onChange={(e) => setDescription(e.target.value)} error={save.fieldErrors.description} />
      {!team && (
        <CheckList
          label="Members"
          value={members}
          onChange={setMembers}
          options={(users.data ?? []).map((u) => ({ value: u.id, label: u.name, sub: u.job_title ?? undefined }))}
          empty={users.isPending ? 'Loading people…' : 'No people available — add members later.'}
        />
      )}
      <ModalActions>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" loading={save.isPending}>
          {team ? 'Save changes' : 'Create team'}
        </Button>
      </ModalActions>
    </form>
  )
}

export function TeamsPage() {
  useDocumentTitle('Teams')
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const q = useDebounced(search)
  const query = useQuery({ queryKey: ['teams', q], queryFn: () => teamsApi.list({ search: q, per_page: 100 }) })
  const canManage = useCanManage()
  const newButton = canManage && (
    <Button onClick={() => setCreating(true)}>
      <Plus className="size-4" /> New team
    </Button>
  )

  return (
    <>
      <PageHeader title="Teams" subtitle="Groups of people who deliver projects together." actions={newButton} />
      <SearchInput aria-label="Search teams" placeholder="Search teams…" value={search} onChange={(e) => setSearch(e.target.value)} className="mb-4 w-full sm:w-72" />
      <QueryState
        query={query}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <Card>
            <EmptyState icon={Users} title={q ? 'No teams match your search' : 'No teams yet'} message={q ? undefined : canManage ? 'Create a team and add members to it.' : 'Teams you belong to will show up here.'} action={!q && newButton} />
          </Card>
        }
      >
        {({ items }) => (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((t) => (
              <Link key={t.id} to={`/teams/${t.id}`} className="group">
                <Card className="flex h-full flex-col p-5 transition-shadow group-hover:shadow-pop">
                  <div className="flex items-center gap-3">
                    <Avatar name={t.name} size="md" />
                    <div className="min-w-0">
                      <h2 className="truncate text-[15px] font-semibold text-ink group-hover:text-primary">{t.name}</h2>
                      <p className="text-xs text-body">
                        {num(t.members_count, t.members?.length ?? 0)} members · {num(t.active_projects_count ?? t.projects_count)} active projects
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 line-clamp-2 min-h-10 flex-1 text-[13px] leading-5 text-body">{t.description || 'No description provided.'}</p>
                  {!!t.members?.length && (
                    <div className="mt-3 border-t border-line pt-3.5">
                      <AvatarStack people={t.members} max={6} />
                    </div>
                  )}
                </Card>
              </Link>
            ))}
          </div>
        )}
      </QueryState>
      <TeamFormModal open={creating} onClose={() => setCreating(false)} />
    </>
  )
}

function AddMemberModal({ team, open, onClose }: { team: Team; open: boolean; onClose: () => void }) {
  const users = useUserOptions(open)
  const roles = useQuery({ queryKey: ['team-roles'], queryFn: teamsApi.roles, enabled: open, staleTime: Infinity })
  const [userId, setUserId] = useState('')
  const [role, setRole] = useState('')
  const roleNames = (roles.data?.roles ?? []).map(textOf).filter(Boolean)
  const existing = new Set(team.members?.map((m) => m.id))
  const add = useMut(
    () => teamsApi.addMembers(team.id, [{ user_id: Number(userId), role_in_team: role || roles.data?.default || undefined }]),
    {
      invalidate: [['team', team.id], ['teams']],
      success: 'Member added',
      onSuccess: () => {
        setUserId('')
        onClose()
      },
    },
  )
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (userId) add.mutate()
  }
  return (
    <Modal open={open} onClose={onClose} title="Add member" size="sm">
      <form onSubmit={onSubmit} className="space-y-4">
        <Select label="Person" required value={userId} onChange={(e) => setUserId(e.target.value)}>
          <option value="">{users.isPending ? 'Loading people…' : 'Select a person'}</option>
          {users.data
            ?.filter((u) => !existing.has(u.id))
            .map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
        </Select>
        <Select label="Role in team" value={role || roles.data?.default || ''} onChange={(e) => setRole(e.target.value)}>
          {roleNames.length === 0 && <option value="">Member</option>}
          {roleNames.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </Select>
        <ModalActions>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={add.isPending} disabled={!userId}>
            Add member
          </Button>
        </ModalActions>
      </form>
    </Modal>
  )
}

export function TeamDetailsPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const query = useQuery({ queryKey: ['team', id], queryFn: () => teamsApi.get(id) })
  useDocumentTitle(query.data?.name ?? 'Team')
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const canManage = useCanManage()
  const removeMember = useMut((userId: ID) => teamsApi.removeMember(id, userId), {
    invalidate: [['team', id], ['teams']],
    success: 'Member removed',
  })
  const remove = useMut(() => teamsApi.remove(id), {
    invalidate: [['teams'], ['options', 'teams']],
    success: 'Team deleted',
    onSuccess: () => navigate('/teams'),
  })

  return (
    <>
      <Link to="/teams" className="mb-4 inline-flex items-center gap-1.5 text-[13px] text-body hover:text-ink">
        <ArrowLeft className="size-4" /> All teams
      </Link>
      <QueryState query={query}>
        {(team) => {
          const members = team.members ?? []
          return (
            <>
              <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-4">
                  <Avatar name={team.name} size="md" className="size-12 text-base" />
                  <div className="min-w-0">
                    <h1 className="text-2xl font-semibold tracking-tight text-ink">{team.name}</h1>
                    <p className="mt-0.5 text-sm text-body">
                      {members.length} members · {num(team.active_projects_count)} active projects
                      {team.creator && ` · Created by ${team.creator.name}`}
                    </p>
                  </div>
                </div>
                <div className={canManage ? 'flex gap-2' : 'hidden'}>
                  <Button variant="outline" onClick={() => setEditing(true)}>
                    <Pencil className="size-4" /> Edit
                  </Button>
                  <Button variant="outline" size="icon" className="size-10 hover:text-danger" aria-label="Delete team" onClick={() => setDeleting(true)}>
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
              {team.description && <p className="mb-5 max-w-3xl text-sm leading-relaxed text-body">{team.description}</p>}

              <Card>
                <CardHeader
                  title="Members"
                  action={
                    canManage && (
                      <Button size="sm" onClick={() => setAdding(true)}>
                        <UserPlus className="size-4" /> Add member
                      </Button>
                    )
                  }
                />
                {members.length === 0 ? (
                  <EmptyState icon={Users} title="No members yet" message={canManage ? 'Add people to start assigning work to this team.' : undefined} />
                ) : (
                  <Table head={['Name', 'Role', 'Joined', '']}>
                    {members.map((m) => (
                      <tr key={m.id}>
                        <td>
                          <div className="flex items-center gap-3">
                            <Avatar name={m.name} src={m.avatar_url} />
                            <div className="min-w-0">
                              <p className="flex items-center gap-1.5 truncate font-medium text-ink">
                                {m.name}
                                {m.is_leader && <Crown className="size-3.5 text-warning" aria-label="Team leader" />}
                              </p>
                              <p className="truncate text-xs text-body">{m.email}</p>
                            </div>
                          </div>
                        </td>
                        <td>
                          <Badge tone={m.is_leader ? 'blue' : 'gray'}>{m.role_in_team ?? 'Member'}</Badge>
                        </td>
                        <td className="whitespace-nowrap text-body">{m.joined_at ? formatDate(m.joined_at) : '—'}</td>
                        <td>
                          <div className={canManage ? 'flex justify-end' : 'hidden'}>
                            <Button variant="ghost" size="icon" aria-label={`Remove ${m.name}`} className="hover:text-danger" onClick={() => removeMember.mutate(m.id)}>
                              <Trash2 className="size-4" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </Table>
                )}
              </Card>

              <TeamFormModal open={editing} onClose={() => setEditing(false)} team={team} />
              <AddMemberModal team={team} open={adding} onClose={() => setAdding(false)} />
            </>
          )
        }}
      </QueryState>
      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        onConfirm={() => remove.mutate()}
        loading={remove.isPending}
        title="Delete team?"
        message="Members stay in the workspace, but the team and its project assignments are removed."
      />
    </>
  )
}
