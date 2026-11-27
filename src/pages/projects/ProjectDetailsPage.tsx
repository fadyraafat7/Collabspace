import { useQuery } from '@tanstack/react-query'
import { BadgeCheck, Briefcase, CalendarClock, CalendarDays, ChevronDown, ChevronRight, CircleCheck, Info, Pencil, Plus, Trash2, Users } from 'lucide-react'
import { useId, useState, type ReactNode, type SelectHTMLAttributes } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ProjectFiles } from '@/components/ProjectFiles'
import { TaskBoard } from '@/components/TaskBoard'
import { Button } from '@/components/ui/Button'
import { CheckList } from '@/components/ui/Form'
import { ConfirmDialog, Modal, ModalActions } from '@/components/ui/Modal'
import { Gauge } from '@/components/ui/Gauge'
import { Avatar, Card, EmptyState, ProgressBar, QueryState, Tabs } from '@/components/ui/Misc'
import { useDocumentTitle, useMut } from '@/lib/hooks'
import { useTeamOptions } from '@/lib/options'
import { projectsApi } from '@/lib/services'
import { useCanManage } from '@/context/AuthContext'
import { cn, isObj, num } from '@/lib/utils'
import { ProjectFormModal } from '@/pages/projects/ProjectFormModal'
import type { ID, ProjectOverview } from '@/types'

const TABS = [
  { value: 'overview', label: 'Overview' },
  { value: 'board', label: 'Tasks' },
  { value: 'teams', label: 'Teams' },
  { value: 'files', label: 'Files' },
] as const
type Tab = (typeof TABS)[number]['value']

/** "Oct 12" style date, as in the design. */
function shortDate(value?: string | null): string {
  if (!value) return '—'
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value)
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

const clampPct = (v: number) => Math.max(0, Math.min(100, Number.isFinite(v) ? v : 0))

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
      <QueryState query={query}>
        {(p) => (
          <>
            <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-1.5 text-[13px]">
                  <Link to="/projects" className="text-body hover:text-ink">
                    Projects
                  </Link>
                  <ChevronRight className="size-3.5 text-body" aria-hidden />
                  <span className="max-w-64 truncate text-ink" aria-current="page">
                    {p.name}
                  </span>
                </nav>
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="text-[28px] leading-9 font-semibold tracking-tight text-ink">{p.name}</h1>
                  <span className="rounded-full bg-success-soft px-2.5 py-1 text-xs font-medium text-success">
                    {Math.round(num(p.progress_percentage))}% Completed
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-start gap-3">
                <div className={canManage ? 'flex gap-2' : 'hidden'}>
                  <Button variant="outline" size="icon" className="size-10" aria-label="Edit project" onClick={() => setEditing(true)}>
                    <Pencil className="size-4" />
                  </Button>
                  <Button variant="outline" size="icon" className="size-10 hover:text-danger" aria-label="Delete project" onClick={() => setDeleting(true)}>
                    <Trash2 className="size-4" />
                  </Button>
                </div>
                <DueDateCard project={p} />
              </div>
            </div>

            <Tabs tabs={[...TABS]} value={tab} onChange={(t) => setParams(t === 'overview' ? {} : { tab: t }, { replace: true })} />
            {tab === 'overview' && <Overview project={p} />}
            {tab === 'board' && <TaskBoard projectId={id} />}
            {tab === 'teams' && <ProjectTeams projectId={id} />}
            {tab === 'files' && <ProjectFiles projectId={id} />}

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

/** Time elapsed between start date and deadline. */
function DueDateCard({ project: p }: { project: ProjectOverview }) {
  const due = p.due_date_indicator
  const start = due?.start_date ?? p.start_date
  const deadline = due?.deadline ?? p.deadline
  const done = p.status === 'Completed'
  // The API can report negative days remaining without flagging the project as overdue.
  const dueToday = !done && due?.days_remaining === 0
  const overdue = !done && !dueToday && !!due && (due.is_overdue || due.days_remaining < 0)
  const elapsed = done || overdue ? 100 : due && due.total_days > 0 ? clampPct(((due.total_days - due.days_remaining) / due.total_days) * 100) : 0
  return (
    <Card className="w-full px-4 py-3 sm:w-64">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[13px] font-medium text-ink">Due Date</p>
        {done ? (
          <p className="text-[11px] font-medium text-success">Completed</p>
        ) : dueToday ? (
          <p className="text-[11px] font-medium text-warning">Due today</p>
        ) : (
          due && (
            <p className={cn('text-[11px]', overdue ? 'font-medium text-danger' : 'text-body')}>
              {overdue ? `${Math.abs(due.days_remaining)} days overdue` : `${due.days_remaining} days left`}
            </p>
          )
        )}
      </div>
      <div
        role="progressbar"
        aria-label="Time elapsed"
        aria-valuenow={Math.round(elapsed)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="my-2 h-1 overflow-hidden rounded-full bg-line"
      >
        <div className={cn('h-full rounded-full', done ? 'bg-success' : overdue ? 'bg-danger' : 'bg-primary')} style={{ width: `${elapsed}%` }} />
      </div>
      <div className="flex justify-between gap-2 text-[11px] text-ink">
        <span>
          <span className="text-body">Start Date:</span> {shortDate(start)}
        </span>
        <span>
          <span className="text-body">Deadline:</span> {shortDate(deadline)}
        </span>
      </div>
    </Card>
  )
}

/** Borderless dropdown with a leading chevron, as used in the design's card headers. */
function InlineSelect({ children, className, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { 'aria-label': string; children: ReactNode }) {
  return (
    <span className={cn('relative inline-flex items-center', className)}>
      <ChevronDown className="pointer-events-none absolute left-0 size-4 text-ink" aria-hidden />
      <select
        className="max-w-40 cursor-pointer appearance-none truncate rounded-md bg-transparent py-1 pr-1 pl-5 text-xs text-ink outline-none hover:bg-surface focus-visible:ring-2 focus-visible:ring-primary/20"
        {...rest}
      >
        {children}
      </select>
    </span>
  )
}

function Overview({ project: p }: { project: ProjectOverview }) {
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="min-w-0 space-y-5 lg:col-span-2">
        <Card className="p-5">
          <h2 className="text-lg font-medium text-ink">Description</h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed whitespace-pre-line text-body">{p.description || 'No description provided.'}</p>
        </Card>
        <OverviewChart projectId={p.id} />
        <ProjectDetails project={p} />
      </div>
      <div className="min-w-0 space-y-5">
        <ProgressCard project={p} />
        <TeamMembers project={p} />
      </div>
    </div>
  )
}

const SERIES = [
  { key: 'created_tasks', label: 'Tasks created' },
  { key: 'completed_tasks', label: 'Tasks completed' },
  { key: 'progress_percentage', label: 'Progress (%)' },
] as const
type SeriesKey = (typeof SERIES)[number]['key']

const thisYear = new Date().getFullYear()
const PERIODS = [
  { value: 'year', label: 'This Year', params: { period: 'year', year: thisYear } },
  { value: '6_months', label: 'Last 6 Months', params: { period: '6_months' } },
  { value: 'last_year', label: 'Last Year', params: { period: 'year', year: thisYear - 1 } },
] as const
type Period = (typeof PERIODS)[number]['value']

type ChartRow = { month?: string; label?: string; is_future?: boolean } & Partial<Record<SeriesKey, number | null>>

function OverviewChart({ projectId }: { projectId: ID }) {
  const gradientId = useId()
  const [series, setSeries] = useState<SeriesKey>('created_tasks')
  const [period, setPeriod] = useState<Period>('year')
  const periodParams = PERIODS.find((x) => x.value === period)!.params
  const chart = useQuery({
    queryKey: ['project', projectId, 'chart', period],
    queryFn: () => projectsApi.chart(projectId, periodParams),
    placeholderData: (prev) => prev,
  })
  const raw = isObj(chart.data) && isObj(chart.data.chart) ? chart.data.chart.data : undefined
  // Months that haven't happened yet have no data; leave them off the line.
  const rows = (Array.isArray(raw) ? (raw as ChartRow[]) : [])
    .filter((r) => !r.is_future)
    .map((r) => ({ month: r.month ?? r.label ?? '', value: num(r[series]) }))
  const label = SERIES.find((x) => x.key === series)!.label

  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-medium text-ink">Project overview</h2>
        <div className="flex items-center gap-3">
          <InlineSelect aria-label="Chart data" value={series} onChange={(e) => setSeries(e.target.value as SeriesKey)}>
            {SERIES.map((x) => (
              <option key={x.key} value={x.key}>
                {x.label}
              </option>
            ))}
          </InlineSelect>
          <InlineSelect aria-label="Chart period" value={period} onChange={(e) => setPeriod(e.target.value as Period)}>
            {PERIODS.map((x) => (
              <option key={x.value} value={x.value}>
                {x.label}
              </option>
            ))}
          </InlineSelect>
        </div>
      </div>
      {chart.isPending ? (
        <div className="h-[220px] animate-pulse rounded-lg bg-surface" />
      ) : rows.length === 0 ? (
        <EmptyState compact title="No activity to chart yet" />
      ) : (
        <div className="h-[220px]" role="img" aria-label={`${label} per month`}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={rows} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#005afb" stopOpacity={0.14} />
                  <stop offset="100%" stopColor="#005afb" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="#e9e9ea" />
              <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#718096' }} dy={6} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#718096' }} width={40} />
              <Tooltip
                formatter={(v) => [series === 'progress_percentage' ? `${v}%` : v, label]}
                contentStyle={{ borderRadius: 10, border: '1px solid #e9e9ea', fontSize: 12 }}
              />
              <Area type="monotone" dataKey="value" stroke="#005afb" strokeWidth={2} fill={`url(#${gradientId})`} animationDuration={400} activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  )
}

function ProjectDetails({ project: p }: { project: ProjectOverview }) {
  const items = [
    { icon: Briefcase, tint: 'bg-primary-soft text-primary', label: 'Status', value: p.status ?? '—' },
    { icon: CalendarDays, tint: 'bg-violet-soft text-violet', label: 'Start Date', value: shortDate(p.due_date_indicator?.start_date ?? p.start_date) },
    { icon: CalendarClock, tint: 'bg-warning-soft text-warning', label: 'Deadline', value: shortDate(p.due_date_indicator?.deadline ?? p.deadline) },
    { icon: Info, tint: 'bg-danger-soft text-danger', label: 'Priority', value: p.priority ?? '—' },
    { icon: CircleCheck, tint: 'bg-surface text-ink', label: 'Total Tasks', value: String(p.tasks_statistics?.total ?? 0) },
  ]
  return (
    <Card className="p-5">
      <h2 className="mb-4 text-lg font-medium text-ink">Project Details</h2>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3">
        {items.map(({ icon: Icon, tint, label, value }) => (
          <div key={label} className="flex items-center gap-3">
            <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-full', tint)}>
              <Icon className="size-[18px]" aria-hidden />
            </span>
            <div className="min-w-0">
              <dt className="text-[11px] text-body">{label}</dt>
              <dd className="truncate text-sm font-semibold text-ink">{value}</dd>
            </div>
          </div>
        ))}
      </dl>
    </Card>
  )
}

function ProgressCard({ project: p }: { project: ProjectOverview }) {
  const stats = p.tasks_statistics
  const total = stats?.total ?? 0
  const pct = num(p.progress_percentage, num(stats?.completion_rate))
  const rows = [
    { label: 'Pending tasks', value: stats?.pending ?? 0, dot: 'bg-muted' },
    { label: 'In progress tasks', value: stats?.in_progress ?? 0, dot: 'bg-primary' },
    // Only shown when used, so the row matches the design's three columns in the common case.
    ...(stats?.in_review ? [{ label: 'In review tasks', value: stats.in_review, dot: 'bg-violet' }] : []),
    { label: 'Completed tasks', value: stats?.completed ?? 0, dot: 'bg-success' },
  ]
  return (
    <Card className="p-5">
      <h2 className="text-lg font-medium text-ink">Project Progress</h2>
      <div className="mt-4" role="img" aria-label={`${Math.round(pct)}% of the project completed`}>
        <Gauge value={pct} />
        <p className="mt-1 text-center text-lg font-semibold text-ink tabular-nums">{Math.round(pct)}%</p>
        <p className="text-center text-xs text-ink">Project Completed</p>
      </div>
      <dl className={cn('mt-5 grid gap-2', rows.length === 4 ? 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-2' : 'grid-cols-3')}>
        {rows.map((r) => (
          <div key={r.label} className="text-center">
            <dd className="text-[15px] font-semibold text-ink tabular-nums">
              {r.value}
              <span className="font-normal text-body">/{total}</span>
            </dd>
            <dt className="mt-0.5 text-[11px] leading-tight text-body">
              {/* Inline dot so it stays beside the first word when the label wraps. */}
              <span className={cn('mr-1 inline-block size-1.5 rounded-full align-middle', r.dot)} aria-hidden />
              {r.label}
            </dt>
          </div>
        ))}
      </dl>
    </Card>
  )
}

interface TeamMemberRow {
  id: ID
  name: string
  avatar_url?: string | null
  role_in_team?: string
  is_leader?: boolean
  tasks_completed?: number | string
  tasks_total?: number | string
  progress_percentage?: number | string | null
}

function TeamMembers({ project: p }: { project: ProjectOverview }) {
  const teams = useQuery({ queryKey: ['project', p.id, 'teams'], queryFn: () => projectsApi.teams(p.id) })
  const [teamId, setTeamId] = useState<ID | null>(null)
  const list = teams.data?.items ?? []
  const team = list.find((t) => t.id === teamId) ?? list[0]
  const members = (Array.isArray(team?.members) ? (team.members as TeamMemberRow[]) : [])
    // Leaders first, as in the design.
    .toSorted((a, b) => Number(!!b.is_leader) - Number(!!a.is_leader))

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center gap-3">
        <h2 className="text-lg font-medium text-ink">Team Members</h2>
        {list.length > 0 && (
          <InlineSelect aria-label="Team" value={team?.id ?? ''} onChange={(e) => setTeamId(Number(e.target.value))}>
            {list.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </InlineSelect>
        )}
      </div>
      {teams.isPending ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-9 animate-pulse rounded-lg bg-surface" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyState compact icon={Users} title="No teams on this project" message="Assign a team from the Teams tab." />
      ) : members.length === 0 ? (
        <EmptyState compact icon={Users} title="This team has no members yet" />
      ) : (
        <ul className="scrollbar-thin max-h-72 space-y-3.5 overflow-y-auto pr-1">
          {members.map((m) => (
            <li key={m.id} className="flex items-center gap-3">
              <span className="relative shrink-0">
                <Avatar name={m.name} src={m.avatar_url} />
                {m.is_leader && <BadgeCheck className="absolute -top-1 -right-1 size-4 fill-primary text-white" aria-label="Team leader" />}
              </span>
              <span className="min-w-0 truncate text-sm text-ink">{m.name}</span>
              {m.is_leader ? (
                <span className="shrink-0 rounded bg-surface px-1.5 py-0.5 text-[10px] font-medium text-ink">Leader</span>
              ) : (
                m.role_in_team && <span className="ml-auto shrink-0 truncate text-[11px] text-body">{m.role_in_team}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

// Header tints cycle per team, as in the design (pink, violet, teal, gray).
const TEAM_TINTS = [
  { header: 'bg-[#fcebf4]', text: 'text-[#b4458a]' },
  { header: 'bg-violet-soft', text: 'text-violet' },
  { header: 'bg-[#e3f6f6]', text: 'text-[#1f8f8f]' },
  { header: 'bg-[#ececee]', text: 'text-ink' },
]

const pad2 = (n: number) => String(n).padStart(2, '0')

function ProjectTeams({ projectId }: { projectId: ID }) {
  const key = ['project', projectId, 'teams']
  const query = useQuery({ queryKey: key, queryFn: () => projectsApi.teams(projectId) })
  const [assigning, setAssigning] = useState(false)
  const [selected, setSelected] = useState<ID[]>([])
  const [toRemove, setToRemove] = useState<{ id: ID; name: string } | null>(null)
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
  const remove = useMut((teamId: ID) => projectsApi.removeTeam(projectId, teamId), {
    invalidate,
    success: 'Team removed from project',
    onSuccess: () => setToRemove(null),
  })
  const canManage = useCanManage()
  const assignButton = canManage && (
    <Button size="sm" onClick={() => setAssigning(true)}>
      <Plus className="size-4" /> Assign teams
    </Button>
  )

  return (
    <>
      {canManage && <div className="mb-4 flex justify-end">{assignButton}</div>}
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
          <div className="grid items-start gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {items.map((t, i) => {
              const tint = TEAM_TINTS[i % TEAM_TINTS.length]
              const members = (Array.isArray(t.members) ? (t.members as TeamMemberRow[]) : []).toSorted(
                (a, b) => Number(!!b.is_leader) - Number(!!a.is_leader),
              )
              return (
                <section key={t.id} aria-label={t.name} className="overflow-hidden rounded-[14px] border border-line bg-white shadow-card">
                  <header className={cn('group flex items-center gap-2 px-4 py-4', tint.header)}>
                    <Link to={`/teams/${t.id}`} className="min-w-0 truncate text-lg font-medium text-ink hover:underline">
                      {t.name}
                    </Link>
                    <span className={cn('ml-auto shrink-0 text-xs', tint.text)}>{Math.round(num(t.completion_percentage))}% Completed</span>
                    {canManage && (
                      <button
                        onClick={() => setToRemove({ id: t.id, name: t.name })}
                        aria-label={`Remove ${t.name} from project`}
                        title="Remove from project"
                        className="-mr-1 flex size-7 shrink-0 items-center justify-center rounded-md text-body opacity-0 transition-opacity group-hover:opacity-100 hover:bg-white/70 hover:text-danger focus-visible:opacity-100"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </header>
                  {members.length === 0 ? (
                    <p className="px-4 py-6 text-center text-xs text-body">No members in this team yet.</p>
                  ) : (
                    <>
                      <div className="flex justify-between px-4 pt-3 pb-1 text-[11px] font-medium text-ink">
                        <span>Name</span>
                        <span>Tasks</span>
                      </div>
                      <ul className="divide-y divide-line px-4 pb-2">
                        {members.map((m) => {
                          const done = num(m.tasks_completed)
                          const total = num(m.tasks_total)
                          const pct = m.progress_percentage != null ? num(m.progress_percentage) : total ? (done / total) * 100 : 0
                          return (
                            <li key={m.id} className="flex items-center gap-2.5 py-3">
                              <span className="relative shrink-0">
                                <Avatar name={m.name} src={m.avatar_url} />
                                {m.is_leader && <BadgeCheck className="absolute -top-1 -right-1 size-4 fill-primary text-white" aria-label="Team leader" />}
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="flex items-baseline gap-2">
                                  <span className="truncate text-[13px] text-ink">{m.name}</span>
                                  <span className="shrink-0 truncate text-[10px] text-body">{m.is_leader ? 'Leader' : m.role_in_team}</span>
                                </p>
                                <div className="mt-1.5 flex items-center gap-2.5">
                                  <ProgressBar value={pct} className="h-1 bg-primary-soft" />
                                  <span className="shrink-0 text-[11px] text-ink tabular-nums" aria-label={`${done} of ${total} tasks done`}>
                                    {pad2(done)}/{pad2(total)}
                                  </span>
                                </div>
                              </div>
                            </li>
                          )
                        })}
                      </ul>
                    </>
                  )}
                </section>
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
      <ConfirmDialog
        open={!!toRemove}
        onClose={() => setToRemove(null)}
        onConfirm={() => toRemove && remove.mutate(toRemove.id)}
        loading={remove.isPending}
        title="Remove team from project?"
        message={`${toRemove?.name} will no longer be assigned to this project.`}
        confirmLabel="Remove"
      />
    </>
  )
}
