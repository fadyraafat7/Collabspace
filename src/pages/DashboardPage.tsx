import { useQueries, useQuery } from '@tanstack/react-query'
import {
  BadgeCheck,
  Bot,
  CalendarDays,
  ClipboardList,
  Download,
  File as FileIcon,
  FileArchive,
  FileImage,
  FileSpreadsheet,
  FileText,
  ListChecks,
  Send,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react'
import { useId, useState, type FormEvent, type ReactNode, type SelectHTMLAttributes } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'
import { Gauge } from '@/components/ui/Gauge'
import { Avatar, AvatarStack, Card, EmptyState, ErrorState } from '@/components/ui/Misc'
import { useAuth, useCanManage } from '@/context/AuthContext'
import { getErrorMessage } from '@/lib/api'
import { useDocumentTitle, useNow } from '@/lib/hooks'
import { useProjectOptions } from '@/lib/options'
import { dashboardApi, filesApi, projectsApi, reportsApi, teamsApi } from '@/lib/services'
import { cn, isObj, num, timeAgo, toTaskStatus } from '@/lib/utils'
import type { ID, PersonRef } from '@/types'

/* ------------------------------ API shapes ------------------------------ */

interface MonthPoint {
  month?: string
  is_future?: boolean
  created_tasks?: number
  completed_tasks?: number
}
interface DashboardData {
  overview?: {
    projects?: { total: number; active: number; completed: number; average_progress: number }
    tasks?: { total: number; pending: number; in_progress: number; in_review: number; completed: number; overdue: number; completion_rate: number }
  }
  project_overview?: { data?: MonthPoint[] }
  active_projects?: { items: { id: ID; name: string; progress: number; tasks_total?: number | null; tasks_completed?: number | null }[] }
  tasks?: { items: { id: ID; name: string; priority?: string; status?: string; status_label?: string; due_date?: string | null; project?: { id: ID; name: string } }[] }
  teams?: { items: { id: ID; name: string; members_count?: number }[] }
  upcoming_meetings?: { items: { id: ID; title: string; date?: string; meeting_date?: string; start_time?: string; end_time?: string; participants?: PersonRef[] }[] }
  recent_files?: { items: { id: ID; name: string; mime_type?: string | null; file_size_formatted?: string; uploaded_by?: { id: ID; name: string } | string; created_at?: string }[] }
}

/* ------------------------------ Small parts ------------------------------ */

function Panel({ title, action, children, className }: { title: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={cn('flex flex-col p-4', className)}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-[17px] font-medium text-ink">{title}</h2>
        {action}
      </div>
      {children}
    </Card>
  )
}

const ViewAll = ({ to }: { to: string }) => (
  <Link to={to} className="text-[11px] font-medium text-primary hover:underline">
    View All
  </Link>
)

function InlineSelect({ children, className, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { 'aria-label': string; children: ReactNode }) {
  return (
    <select
      className={cn('max-w-36 cursor-pointer truncate rounded-md bg-transparent py-1 text-[11px] font-medium text-ink outline-none hover:bg-surface focus-visible:ring-2 focus-visible:ring-primary/20', className)}
      {...rest}
    >
      {children}
    </select>
  )
}

const shortDate = (v?: string | null) => (v ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T00:00:00` : v).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '')
const hhmm = (t?: string) => (t ? t.slice(0, 5) : '')

/** Month-over-month change of completed tasks, from the dashboard's monthly series. */
function Trend({ value, label }: { value: number; label: string }) {
  const up = value >= 0
  const Icon = up ? TrendingUp : TrendingDown
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-body">
      <Icon className={cn('size-3.5', up ? 'text-success' : 'text-danger')} aria-hidden />
      <span className={up ? 'text-success' : 'text-danger'}>
        {up ? '+' : ''}
        {value}
      </span>
      {label}
    </span>
  )
}

function StatCard({ title, value, total, icon: Icon, tone, note }: { title: string; value: number; total: number; icon: LucideIcon; tone: 'amber' | 'blue' | 'green'; note: ReactNode }) {
  const colors = {
    amber: { chip: 'bg-warning-soft text-warning', bar: 'bg-[#f5a524]', track: 'bg-warning-soft' },
    blue: { chip: 'bg-primary-soft text-primary', bar: 'bg-primary', track: 'bg-primary-soft' },
    green: { chip: 'bg-success-soft text-success', bar: 'bg-success', track: 'bg-success-soft' },
  }[tone]
  const pct = total ? (value / total) * 100 : 0
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-[15px] font-medium text-ink">{title}</h2>
        <span className={cn('flex size-8 items-center justify-center rounded-lg', colors.chip)}>
          <Icon className="size-4" aria-hidden />
        </span>
      </div>
      <div className="mt-1 flex items-baseline gap-3">
        <p className="text-[28px] font-semibold text-ink tabular-nums">{value}</p>
        {note}
      </div>
      <p className="mt-1 text-right text-[10px] text-body tabular-nums">
        {value}/{total}
      </p>
      <div className={cn('mt-1 h-1.5 overflow-hidden rounded-full', colors.track)} role="progressbar" aria-label={`${title}: ${Math.round(pct)}% of all tasks`} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
        <div className={cn('h-full rounded-full', colors.bar)} style={{ width: `${pct}%` }} />
      </div>
    </Card>
  )
}

/* ------------------------------ Sections ------------------------------ */

const PERIODS = [
  { value: 'year', label: 'This Year' },
  { value: '6_months', label: 'Last 6 Months' },
  { value: 'last_year', label: 'Last Year' },
] as const
type Period = (typeof PERIODS)[number]['value']
const periodParams = (p: Period) => (p === '6_months' ? { period: '6_months' } : { period: 'year', year: new Date().getFullYear() - (p === 'last_year' ? 1 : 0) })

function ProjectOverviewChart({ initial }: { initial?: MonthPoint[] }) {
  const gradientId = useId()
  const projects = useProjectOptions()
  const [projectId, setProjectId] = useState<ID | null>(null)
  const [period, setPeriod] = useState<Period>('year')
  // The workspace series comes from /dashboard (which takes a period); one project's from its overview.
  const series = useQuery({
    queryKey: ['dashboard', 'overview-chart', projectId ?? 'all', period],
    queryFn: async () => {
      const data = projectId == null ? await dashboardApi.get(periodParams(period)) : await projectsApi.chart(projectId, periodParams(period))
      const chart = isObj(data) ? (projectId == null ? data.project_overview : data.chart) : undefined
      return (isObj(chart) && Array.isArray(chart.data) ? chart.data : []) as MonthPoint[]
    },
    initialData: projectId == null && period === 'year' ? initial : undefined,
    placeholderData: (prev) => prev,
  })
  const rows = (series.data ?? []).filter((p) => !p.is_future).map((p) => ({ month: p.month, created: num(p.created_tasks), completed: num(p.completed_tasks) }))

  return (
    <Panel
      title="Project overview"
      className="md:col-span-2"
      action={
        <div className="flex items-center gap-2">
          <InlineSelect aria-label="Project" value={projectId ?? ''} onChange={(e) => setProjectId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">All Projects</option>
            {projects.data?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </InlineSelect>
          <InlineSelect aria-label="Period" value={period} onChange={(e) => setPeriod(e.target.value as Period)}>
            {PERIODS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </InlineSelect>
        </div>
      }
    >
      {series.isError ? (
        <ErrorState error={series.error} onRetry={series.refetch} />
      ) : !series.data ? (
        <div className="h-[200px] animate-pulse rounded-lg bg-surface" />
      ) : rows.every((r) => !r.created && !r.completed) ? (
        <EmptyState compact title="No task activity in this period" />
      ) : (
        <div className="h-[200px]" role="img" aria-label="Tasks created and completed per month">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={rows} margin={{ top: 6, right: 6, left: -22, bottom: 0 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#005afb" stopOpacity={0.16} />
                  <stop offset="100%" stopColor="#005afb" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="#e9e9ea" />
              <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#718096' }} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#718096' }} />
              <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #e9e9ea', fontSize: 12 }} formatter={(v, k) => [v, k === 'created' ? 'Tasks created' : 'Tasks completed']} />
              <Area type="monotone" dataKey="created" stroke="#005afb" strokeWidth={2} fill={`url(#${gradientId})`} animationDuration={400} />
              <Area type="monotone" dataKey="completed" stroke="#2a9d6f" strokeWidth={2} strokeDasharray="4 3" fill="none" animationDuration={400} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
      <p className="mt-2 flex gap-4 text-[11px] text-body">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-3 rounded bg-primary" aria-hidden /> Created
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-3 rounded border-t-2 border-dashed border-success" aria-hidden /> Completed
        </span>
      </p>
    </Panel>
  )
}

const PROJECT_TINTS = [
  { icon: 'bg-violet-soft text-violet', bar: 'bg-[#7b2f8e]', track: 'bg-violet-soft' },
  { icon: 'bg-[#e3f6f6] text-[#1f8f8f]', bar: 'bg-[#13b5a8]', track: 'bg-[#e3f6f6]' },
  { icon: 'bg-primary-soft text-primary', bar: 'bg-primary', track: 'bg-primary-soft' },
]

function ActiveProjects({ items }: { items: NonNullable<DashboardData['active_projects']>['items'] }) {
  return (
    <Panel title="Active Projects" action={<ViewAll to="/projects" />}>
      {items.length === 0 ? (
        <EmptyState compact title="No active projects" />
      ) : (
        <ul className="space-y-2.5">
          {items.slice(0, 3).map((p, i) => {
            const t = PROJECT_TINTS[i % PROJECT_TINTS.length]
            return (
              <li key={p.id}>
                <Link to={`/projects/${p.id}`} className="block rounded-xl border border-line p-2.5 transition-colors hover:border-primary/30">
                  <span className="flex items-center gap-2">
                    <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full', t.icon)}>
                      <ClipboardList className="size-3.5" aria-hidden />
                    </span>
                    <span className="truncate text-[13px] font-medium text-ink">{p.name}</span>
                  </span>
                  <span className={cn('mt-2 block h-1.5 overflow-hidden rounded-full', t.track)}>
                    <span className={cn('block h-full rounded-full', t.bar)} style={{ width: `${Math.max(0, Math.min(100, num(p.progress)))}%` }} />
                  </span>
                  <span className="mt-1.5 block text-[10px] text-ink">
                    {p.tasks_total != null ? `Task: ${num(p.tasks_completed)} /${p.tasks_total}` : `${Math.round(num(p.progress))}% complete`}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

function fileIcon(mime = '', name = ''): { icon: LucideIcon; tint: string } {
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  if (mime.includes('pdf') || ext === 'pdf') return { icon: FileText, tint: 'text-danger' }
  if (mime.startsWith('image/')) return { icon: FileImage, tint: 'text-violet' }
  if (/sheet|excel|csv/.test(mime) || ['xlsx', 'csv'].includes(ext)) return { icon: FileSpreadsheet, tint: 'text-success' }
  if (/zip|rar|7z/.test(mime)) return { icon: FileArchive, tint: 'text-warning' }
  if (/text|json|javascript|sql|xml/.test(mime) || ['sql', 'jsx', 'tsx', 'md', 'txt', 'json'].includes(ext)) return { icon: FileText, tint: 'text-primary' }
  return { icon: FileIcon, tint: 'text-body' }
}

function RecentFiles({ items }: { items: NonNullable<DashboardData['recent_files']>['items'] }) {
  const [busy, setBusy] = useState<ID | null>(null)
  const download = async (f: { id: ID; name: string }) => {
    setBusy(f.id)
    try {
      await filesApi.download(f)
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't download the file."))
    } finally {
      setBusy(null)
    }
  }
  return (
    <Panel title="Recent Files" action={<ViewAll to="/files" />}>
      {items.length === 0 ? (
        <EmptyState compact title="No files yet" />
      ) : (
        <ul className="divide-y divide-line">
          {items.slice(0, 3).map((f) => {
            const { icon: Icon, tint } = fileIcon(f.mime_type ?? '', f.name)
            const by = typeof f.uploaded_by === 'string' ? f.uploaded_by : f.uploaded_by?.name
            return (
              <li key={f.id} className="flex items-center gap-2.5 py-2.5">
                <Icon className={cn('size-6 shrink-0', tint)} strokeWidth={1.6} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] text-ink" title={f.name}>
                    {f.name}
                  </p>
                  <p className="truncate text-[10px] text-body">
                    {by && `By ${by} • `}
                    {timeAgo(f.created_at)}
                  </p>
                </div>
                <button
                  onClick={() => download(f)}
                  disabled={busy === f.id}
                  aria-label={`Download ${f.name}`}
                  className="flex size-7 shrink-0 items-center justify-center rounded-md text-ink hover:bg-surface disabled:opacity-50"
                >
                  {busy === f.id ? <span className="size-3.5 animate-spin rounded-full border-2 border-line border-t-primary" /> : <Download className="size-4" />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

const PRIORITY_PILL: Record<string, string> = {
  critical: 'bg-danger-soft text-danger font-semibold',
  high: 'bg-danger-soft text-danger',
  medium: 'bg-warning-soft text-warning',
  low: 'bg-success-soft text-success',
}
/** How far along the four-step flow a task is (shown with its status, not as a time estimate). */
const STAGE: Record<string, number> = { Pending: 10, 'In Progress': 50, 'In Review': 80, Completed: 100 }

function TasksPanel({ items, now }: { items: NonNullable<DashboardData['tasks']>['items']; now: number }) {
  const today = new Date(now).toDateString()
  return (
    <Panel title="Tasks" action={<ViewAll to="/tasks" />}>
      {items.length === 0 ? (
        <EmptyState compact icon={ListChecks} title="No tasks" />
      ) : (
        <ul className="space-y-2.5">
          {items.slice(0, 3).map((t) => {
            const status = toTaskStatus(t.status_label ?? t.status) ?? 'Pending'
            const due = t.due_date ? (new Date(`${t.due_date.slice(0, 10)}T00:00:00`).toDateString() === today ? 'due today' : `due ${shortDate(t.due_date)}`) : 'no due date'
            const priority = (t.priority ?? '').toLowerCase()
            return (
              <li key={t.id} className="rounded-xl border border-line p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <Link to={t.project ? `/tasks?project=${t.project.id}` : '/tasks'} className="truncate text-[12px] font-medium text-ink hover:text-primary">
                    {t.name}
                  </Link>
                  {priority && <span className={cn('shrink-0 rounded-md px-1.5 py-0.5 text-[10px] capitalize', PRIORITY_PILL[priority] ?? 'bg-surface text-body')}>{priority}</span>}
                </div>
                <div className="mt-2 flex items-center justify-between text-[10px] text-ink">
                  <span>{due}</span>
                  <span className="text-body">{status}</span>
                </div>
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-primary-soft" aria-hidden>
                  <div className={cn('h-full rounded-full', status === 'Completed' ? 'bg-success' : 'bg-primary')} style={{ width: `${STAGE[status]}%` }} />
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

/**
 * A team's members with how many of their tasks are done, from each member's productivity report.
 * Only managers may read other people's reports (others get 403), so members see their own numbers
 * and everyone else's role.
 */
function TeamsPanel({ teams }: { teams: NonNullable<DashboardData['teams']>['items'] }) {
  const { user } = useAuth()
  const canManage = useCanManage()
  const [teamId, setTeamId] = useState<ID | null>(null)
  const selected = teams.find((t) => t.id === teamId) ?? teams[0]
  const team = useQuery({ queryKey: ['team', selected?.id], queryFn: () => teamsApi.get(selected!.id), enabled: !!selected })
  const members = (team.data?.members ?? []).toSorted((a, b) => Number(!!b.is_leader) - Number(!!a.is_leader)).slice(0, 6)
  const reports = useQueries({
    queries: members.map((m) => ({
      queryKey: ['reports', 'users', m.id],
      queryFn: () => reportsApi.user(m.id),
      enabled: canManage || m.id === user?.id,
      staleTime: 5 * 60_000,
    })),
  })

  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          Teams
          {teams.length > 0 && (
            <InlineSelect aria-label="Team" value={selected?.id ?? ''} onChange={(e) => setTeamId(Number(e.target.value))} className="font-normal">
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </InlineSelect>
          )}
        </span>
      }
    >
      {teams.length === 0 ? (
        <EmptyState compact title="You're not on a team yet" />
      ) : team.isPending ? (
        <div className="space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-8 animate-pulse rounded-lg bg-surface" />
          ))}
        </div>
      ) : members.length === 0 ? (
        <EmptyState compact title="No members yet" />
      ) : (
        <>
          <div className="flex justify-between pb-1 text-[10px] text-ink">
            <span>Name</span>
            <span>Tasks</span>
          </div>
          <ul className="divide-y divide-line">
            {members.map((m, i) => {
              const visible = canManage || m.id === user?.id
              const r = reports[i]?.data?.tasks
              const done = num(r?.completed)
              const total = num(r?.total_assigned)
              return (
                <li key={m.id} className="flex items-center gap-2 py-2">
                  <span className="relative shrink-0">
                    <Avatar name={m.name} src={m.avatar_url} size="xs" className="size-7 ring-0" />
                    {m.is_leader && <BadgeCheck className="absolute -top-1 -right-1 size-3.5 fill-primary text-white" aria-label="Team leader" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-baseline gap-1.5 text-[11px] text-ink">
                      <span className="truncate">{m.name}</span>
                      {m.is_leader && <span className="shrink-0 text-[9px] text-body">Leader</span>}
                    </p>
                    {visible ? (
                      <div className="mt-1 h-1 overflow-hidden rounded-full bg-primary-soft" aria-hidden>
                        <div className="h-full rounded-full bg-primary" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
                      </div>
                    ) : (
                      <p className="truncate text-[10px] text-body">{m.role_in_team}</p>
                    )}
                  </div>
                  {visible && (
                    <span className="w-10 shrink-0 text-right text-[10px] text-ink tabular-nums">
                      {r ? `${String(done).padStart(2, '0')}/${String(total).padStart(2, '0')}` : reports[i]?.isError ? '—' : '··'}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
          {selected && (
            <Link to={`/teams/${selected.id}`} className="mt-1 text-center text-[11px] font-medium text-primary hover:underline">
              Open team
            </Link>
          )}
        </>
      )}
    </Panel>
  )
}

function MeetingsPanel({ items, now }: { items: NonNullable<DashboardData['upcoming_meetings']>['items']; now: number }) {
  const today = new Date(now).toDateString()
  return (
    <Panel title="Up coming meetings" action={<ViewAll to="/meetings" />}>
      {items.length === 0 ? (
        <EmptyState compact icon={CalendarDays} title="Nothing scheduled" />
      ) : (
        <ul className="space-y-2.5">
          {items.slice(0, 3).map((m) => {
            const day = m.date ?? m.meeting_date
            const isToday = !!day && new Date(`${day.slice(0, 10)}T00:00:00`).toDateString() === today
            return (
              <li key={m.id}>
                <Link to={`/meetings/${m.id}`} className="block rounded-xl border border-line p-2.5 transition-colors hover:border-primary/30">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-[12px] font-medium text-ink">{m.title}</span>
                    <span className={cn('inline-flex shrink-0 items-center gap-1 text-[10px]', isToday ? 'font-medium text-primary' : 'text-ink')}>
                      {isToday ? 'Today' : shortDate(day)} <CalendarDays className="size-3" aria-hidden />
                    </span>
                  </span>
                  <span className="mt-2 flex items-center justify-between gap-2">
                    <AvatarStack people={m.participants ?? []} max={3} />
                    <span className="text-[10px] text-ink tabular-nums">
                      {hhmm(m.start_time)} - {hhmm(m.end_time)}
                    </span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

/** Entry point to the AI assistant: the question is carried over and asked there. */
function AskAiCard() {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    navigate(q.trim() ? `/assistant?q=${encodeURIComponent(q.trim())}` : '/assistant')
  }
  return (
    <Card className="flex flex-col overflow-hidden bg-gradient-to-b from-white via-[#f4f6fb] to-[#eef2fb] p-4">
      <h2 className="text-[17px] font-medium text-ink">Ask AI</h2>
      <Link to="/assistant" className="group flex flex-1 flex-col items-center justify-center gap-3 py-5 text-center">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-primary-soft text-primary transition-transform group-hover:scale-105">
          <Bot className="size-7" aria-hidden />
        </span>
        <span className="text-[13px] text-ink">ask me anything about...</span>
      </Link>
      <form onSubmit={submit} className="rounded-xl bg-white p-2.5 shadow-card">
        <textarea
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) submit(e)
          }}
          rows={2}
          aria-label="Ask the AI assistant"
          placeholder="ask me anything about..."
          className="w-full resize-none bg-transparent text-[12px] text-ink outline-none placeholder:text-ink/70"
        />
        <div className="flex justify-end">
          <button type="submit" aria-label="Ask" className="flex size-7 items-center justify-center rounded-md text-ink hover:bg-surface hover:text-primary">
            <Send className="size-4" />
          </button>
        </div>
      </form>
    </Card>
  )
}

/* ------------------------------- Page ------------------------------- */

export function DashboardPage() {
  useDocumentTitle('Dashboard')
  const now = useNow()
  const query = useQuery({ queryKey: ['dashboard'], queryFn: () => dashboardApi.get() as Promise<DashboardData> })
  const d = query.data
  const t = d?.overview?.tasks
  const total = num(t?.total)
  const months = (d?.project_overview?.data ?? []).filter((p) => !p.is_future)
  const thisMonth = months.at(-1)
  const lastMonth = months.at(-2)
  const completedTrend = num(thisMonth?.completed_tasks) - num(lastMonth?.completed_tasks)
  const createdTrend = num(thisMonth?.created_tasks) - num(lastMonth?.created_tasks)
  const pctOf = (n: unknown) => (total ? `${Math.round((num(n) / total) * 100)}% of all tasks` : '')

  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />
  if (!d)
    return (
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4" aria-busy>
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className={cn('animate-pulse rounded-[14px] bg-white shadow-card', i < 4 ? 'h-32' : 'h-72')} />
        ))}
      </div>
    )

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <h1 className="sr-only">Dashboard</h1>
      <StatCard title="Pending Tasks" value={num(t?.pending)} total={total} icon={ClipboardList} tone="amber" note={<span className="text-[11px] text-body">{pctOf(t?.pending)}</span>} />
      <StatCard title="In Progress" value={num(t?.in_progress) + num(t?.in_review)} total={total} icon={ListChecks} tone="blue" note={<Trend value={createdTrend} label="new vs last month" />} />
      <StatCard title="Completed" value={num(t?.completed)} total={total} icon={BadgeCheck} tone="green" note={<Trend value={completedTrend} label="vs last month" />} />
      <Card className="flex items-start justify-between gap-2 p-4">
        <div>
          <h2 className="text-[15px] font-medium text-ink">Completion Rate</h2>
          <p className="mt-1 text-[28px] font-semibold text-ink tabular-nums">{Math.round(num(t?.completion_rate))}%</p>
          <p className="mt-2 text-[11px] text-body">
            <span className={num(t?.overdue) ? 'text-danger' : 'text-success'}>{num(t?.overdue)}</span> overdue
          </p>
        </div>
        <Gauge value={num(t?.completion_rate)} className="w-24 shrink-0" />
      </Card>

      <ProjectOverviewChart initial={d.project_overview?.data} />
      <ActiveProjects items={d.active_projects?.items ?? []} />
      <RecentFiles items={d.recent_files?.items ?? []} />

      <TasksPanel items={d.tasks?.items ?? []} now={now} />
      <TeamsPanel teams={d.teams?.items ?? []} />
      <MeetingsPanel items={d.upcoming_meetings?.items ?? []} now={now} />
      <AskAiCard />
    </div>
  )
}
