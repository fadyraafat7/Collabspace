import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, FileText, MessageSquare, Pencil, Plus, Trash2, Users, Video } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AutoChart } from '@/components/AutoChart'
import { FilesPanel } from '@/components/FilesPanel'
import { TaskBoard } from '@/components/TaskBoard'
import { Button } from '@/components/ui/Button'
import { CheckList } from '@/components/ui/Form'
import { ConfirmDialog, Modal, ModalActions } from '@/components/ui/Modal'
import { Avatar, Badge, Card, CardHeader, EmptyState, ProgressBar, QueryState, Tabs } from '@/components/ui/Misc'
import { useDocumentTitle, useMut } from '@/lib/hooks'
import { useTeamOptions } from '@/lib/options'
import { projectsApi } from '@/lib/services'
import { useCanManage } from '@/context/AuthContext'
import { formatDate, num } from '@/lib/utils'
import { MeetingsList } from '@/pages/meetings/MeetingsPage'
import { ProjectChat } from '@/pages/projects/ProjectChat'
import { ProjectFormModal } from '@/pages/projects/ProjectFormModal'
import type { ID, ProjectOverview } from '@/types'

const TABS = [
  { value: 'overview', label: 'Overview' },
  { value: 'board', label: 'Board' },
  { value: 'teams', label: 'Teams' },
  { value: 'chat', label: 'Chat' },
  { value: 'files', label: 'Files' },
  { value: 'meetings', label: 'Meetings' },
] as const
type Tab = (typeof TABS)[number]['value']

export function ProjectDetailsPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const tab = (TABS.find((t) => t.value === params.get('tab'))?.value ?? 'overview') as Tab
  const query = useQuery({ queryKey: ['project', id], queryFn: () => projectsApi.get(id) })
  useDocumentTitle(query.data?.name ?? 'Project')
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const canManage = useCanManage()
  const remove = useMut(() => projectsApi.remove(id), {
    invalidate: [['projects'], ['dashboard'], ['options', 'projects']],
    success: 'Project deleted',
    onSuccess: () => navigate('/projects'),
  })

  return (
    <>
      <Link to="/projects" className="mb-4 inline-flex items-center gap-1.5 text-[13px] text-body hover:text-ink">
        <ArrowLeft className="size-4" /> All projects
      </Link>
      <QueryState query={query}>
        {(p) => (
          <>
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl font-semibold tracking-tight text-ink">{p.name}</h1>
                  <Badge>{p.status}</Badge>
                  <Badge>{p.priority}</Badge>
                </div>
                {p.description && <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-body">{p.description}</p>}
              </div>
              <div className={canManage ? 'flex gap-2' : 'hidden'}>
                <Button variant="outline" onClick={() => setEditing(true)}>
                  <Pencil className="size-4" /> Edit
                </Button>
                <Button variant="outline" size="icon" className="size-10 hover:text-danger" aria-label="Delete project" onClick={() => setDeleting(true)}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </div>

            <Tabs tabs={[...TABS]} value={tab} onChange={(t) => setParams(t === 'overview' ? {} : { tab: t }, { replace: true })} />
            {tab === 'overview' && <Overview project={p} />}
            {tab === 'board' && <TaskBoard projectId={id} />}
            {tab === 'teams' && <ProjectTeams projectId={id} />}
            {tab === 'chat' && <ProjectChat projectId={id} />}
            {tab === 'files' && <FilesPanel projectId={id} />}
            {tab === 'meetings' && <MeetingsList projectId={id} />}

            <ProjectFormModal open={editing} onClose={() => setEditing(false)} project={p} />
          </>
        )}
      </QueryState>
      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        onConfirm={() => remove.mutate()}
        loading={remove.isPending}
        title="Delete project?"
        message="All tasks, files and messages in this project will be removed. This can't be undone."
      />
    </>
  )
}

function Overview({ project: p }: { project: ProjectOverview }) {
  const chart = useQuery({ queryKey: ['project', p.id, 'chart'], queryFn: () => projectsApi.chart(p.id, { period: 'year' }) })
  const due = p.due_date_indicator
  const stats = p.tasks_statistics
  const counts = p.counts
  const breakdown = stats
    ? [
        { label: 'Pending', value: stats.pending, color: 'bg-muted' },
        { label: 'In progress', value: stats.in_progress, color: 'bg-primary' },
        { label: 'In review', value: stats.in_review, color: 'bg-violet' },
        { label: 'Completed', value: stats.completed, color: 'bg-success' },
      ]
    : []
  const members = p.direct_members ?? []

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <p className="text-[13px] text-body">Progress</p>
          <p className="mt-1.5 mb-3 text-[28px] leading-8 font-semibold tabular-nums">{Math.round(num(p.progress_percentage))}%</p>
          <ProgressBar value={num(p.progress_percentage)} />
        </Card>
        <Card className="p-5">
          <p className="text-[13px] text-body">Deadline</p>
          <p className="mt-1.5 text-lg font-semibold">{formatDate(due?.deadline ?? p.deadline)}</p>
          {due && (
            <p className={due.is_overdue ? 'mt-1 text-[13px] font-medium text-danger' : 'mt-1 text-[13px] text-body'}>
              {due.is_overdue ? `Overdue by ${Math.abs(due.days_remaining)} days` : `${due.days_remaining} days remaining`}
            </p>
          )}
          <p className="mt-1 text-xs text-body">Started {formatDate(due?.start_date ?? p.start_date)}</p>
        </Card>
        <Card className="p-5">
          <p className="text-[13px] text-body">Tasks</p>
          <p className="mt-1.5 text-[28px] leading-8 font-semibold tabular-nums">
            {stats?.completed ?? 0}
            <span className="text-base font-normal text-body"> / {stats?.total ?? 0}</span>
          </p>
          <p className="mt-1 text-[13px] text-body">{Math.round(num(stats?.completion_rate))}% completed</p>
        </Card>
        <Card className="grid grid-cols-2 gap-3 p-5 text-[13px] text-body">
          {[
            { icon: Users, label: 'Teams', value: counts?.teams },
            { icon: FileText, label: 'Files', value: counts?.files },
            { icon: Video, label: 'Meetings', value: counts?.meetings },
            { icon: MessageSquare, label: 'Messages', value: counts?.messages },
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-center gap-2">
              <Icon className="size-4 text-muted" aria-hidden />
              <span>
                <span className="font-semibold text-ink tabular-nums">{value ?? 0}</span> {label}
              </span>
            </div>
          ))}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Activity this year" />
          <div className="px-3 pb-4">
            {chart.isPending ? <div className="h-[260px] animate-pulse rounded-lg bg-surface" /> : <AutoChart data={chart.data} />}
          </div>
        </Card>
        <Card>
          <CardHeader title="Task breakdown" />
          <div className="px-5 pb-5">
            {!stats?.total ? (
              <EmptyState compact title="No tasks yet" message="Add tasks from the Board tab." />
            ) : (
              <>
                <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
                  {breakdown.filter((b) => b.value > 0).map((b) => (
                    <div key={b.label} className={b.color} style={{ width: `${(b.value / stats.total) * 100}%` }} />
                  ))}
                </div>
                <ul className="mt-4 space-y-2.5">
                  {breakdown.map((b) => (
                    <li key={b.label} className="flex items-center gap-2.5 text-sm">
                      <span className={`size-2.5 rounded-full ${b.color}`} aria-hidden />
                      <span className="flex-1 text-body">{b.label}</span>
                      <span className="font-semibold tabular-nums">{b.value}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </Card>
      </div>

      {(members.length > 0 || !!p.teams?.length) && (
        <Card>
          <CardHeader title="People" />
          <ul className="grid gap-x-6 gap-y-3 px-5 pb-5 sm:grid-cols-2 lg:grid-cols-3">
            {[...members, ...(p.teams ?? []).flatMap((t) => (t.members ?? []).map((m) => ({ ...m, role: `${m.role_in_team ?? 'Member'} · ${t.name}` })))]
              .filter((m, i, all) => all.findIndex((x) => x.id === m.id) === i)
              .slice(0, 12)
              .map((m) => (
                <li key={m.id} className="flex items-center gap-3">
                  <Avatar name={m.name} src={m.avatar_url} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{m.name}</p>
                    <p className="truncate text-xs text-body">{m.role ?? m.job_title ?? m.email}</p>
                  </div>
                </li>
              ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

function ProjectTeams({ projectId }: { projectId: ID }) {
  const key = ['project', projectId, 'teams']
  const query = useQuery({ queryKey: key, queryFn: () => projectsApi.teams(projectId) })
  const [assigning, setAssigning] = useState(false)
  const [selected, setSelected] = useState<ID[]>([])
  const allTeams = useTeamOptions(assigning)
  const assignedIds = new Set(query.data?.items.map((t) => t.id))
  const invalidate = [key, ['project', projectId]]
  const assign = useMut(() => projectsApi.assignTeams(projectId, selected), {
    invalidate,
    success: 'Teams assigned',
    onSuccess: () => {
      setAssigning(false)
      setSelected([])
    },
  })
  const remove = useMut((teamId: ID) => projectsApi.removeTeam(projectId, teamId), { invalidate, success: 'Team removed from project' })
  const canManage = useCanManage()
  const assignButton = canManage && (
    <Button size="sm" onClick={() => setAssigning(true)}>
      <Plus className="size-4" /> Assign teams
    </Button>
  )

  return (
    <>
      <div className="mb-4 flex justify-end">{assignButton}</div>
      <QueryState
        query={query}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <Card>
            <EmptyState icon={Users} title="No teams on this project" message={canManage ? 'Assign a team to share the work.' : undefined} />
          </Card>
        }
      >
        {({ items }) => (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((t) => {
              const pct = num(t.completion_percentage)
              return (
                <Card key={t.id} className="p-5">
                  <div className="flex items-center gap-3">
                    <Avatar name={t.name} size="md" />
                    <div className="min-w-0 flex-1">
                      <Link to={`/teams/${t.id}`} className="block truncate text-[15px] font-semibold text-ink hover:text-primary">
                        {t.name}
                      </Link>
                      <p className="text-xs text-body">
                        {num(t.completed_tasks)} of {num(t.total_tasks)} tasks done
                        {(typeof t.members === 'string' || typeof t.members === 'number') && ` · ${t.members} members`}
                      </p>
                    </div>
                    <Button variant="ghost" size="icon" aria-label={`Remove ${t.name} from project`} className={canManage ? 'hover:text-danger' : 'hidden'} onClick={() => remove.mutate(t.id)}>
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                  <div className="mt-4 mb-1.5 flex justify-between text-xs text-body">
                    <span>Completion</span>
                    <span className="tabular-nums">{Math.round(pct)}%</span>
                  </div>
                  <ProgressBar value={pct} />
                </Card>
              )
            })}
          </div>
        )}
      </QueryState>

      <Modal open={assigning} onClose={() => setAssigning(false)} title="Assign teams" size="sm">
        <CheckList
          label="Available teams"
          value={selected}
          onChange={setSelected}
          options={(allTeams.data ?? []).filter((t) => !assignedIds.has(t.id)).map((t) => ({ value: t.id, label: t.name }))}
          empty={allTeams.isPending ? 'Loading teams…' : 'Every team is already on this project.'}
        />
        <ModalActions>
          <Button variant="outline" onClick={() => setAssigning(false)}>
            Cancel
          </Button>
          <Button onClick={() => assign.mutate()} loading={assign.isPending} disabled={!selected.length}>
            Assign
          </Button>
        </ModalActions>
      </Modal>
    </>
  )
}
