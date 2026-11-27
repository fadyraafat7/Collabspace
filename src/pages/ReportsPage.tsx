import { useQuery } from '@tanstack/react-query'
import { ChevronDown, Download } from 'lucide-react'
import { useId, useState, type FormEvent, type ReactNode, type SelectHTMLAttributes } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'
import { Button } from '@/components/ui/Button'
import { Input, Select, Textarea } from '@/components/ui/Form'
import { Card, EmptyState, ErrorState } from '@/components/ui/Misc'
import { useAuth, useCanManage } from '@/context/AuthContext'
import { getErrorMessage } from '@/lib/api'
import { useDocumentTitle } from '@/lib/hooks'
import { useProjectOptions, useUserOptions } from '@/lib/options'
import { projectsApi, reportsApi } from '@/lib/services'
import { cn, isObj, num } from '@/lib/utils'
import type { ID } from '@/types'

type Row = Record<string, unknown>
interface MonthPoint {
  month?: string
  label?: string
  is_future?: boolean
  [key: string]: unknown
}

const AXIS = { tickLine: false, axisLine: false, tick: { fontSize: 11, fill: '#718096' } } as const
const TOOLTIP = { contentStyle: { borderRadius: 10, border: '1px solid #e9e9ea', fontSize: 12 } }

/** Monthly points of a report's `chart`, without months that haven't happened yet. */
function monthsOf(report: unknown): MonthPoint[] {
  const chart = isObj(report) ? report.chart : undefined
  const data = isObj(chart) ? chart.data : undefined
  return (Array.isArray(data) ? (data as MonthPoint[]) : []).filter((p) => !p.is_future)
}
const pct = (v: unknown) => `${Math.round(num(v))} %`

interface Loadable {
  isPending: boolean
  isError: boolean
  refetch: () => unknown
}

function KpiCard({ title, query, value, sub }: { title: string; query: Loadable; value: () => string; sub: () => ReactNode }) {
  return (
    <Card className="px-5 py-4">
      <h2 className="text-[17px] font-medium text-ink">{title}</h2>
      <p className="mt-3 text-[36px] leading-10 font-semibold tracking-tight text-ink tabular-nums">
        {query.isPending ? <span className="inline-block h-10 w-24 animate-pulse rounded-lg bg-surface align-middle" /> : query.isError ? '—' : value()}
      </p>
      <p className="mt-3 text-[11px] text-ink">
        {query.isError ? (
          <>
            <span className="text-danger">Couldn't load.</span>{' '}
            <button onClick={() => query.refetch()} className="font-medium text-primary hover:underline">
              Try again
            </button>
          </>
        ) : query.isPending ? (
          ' '
        ) : (
          sub()
        )}
      </p>
    </Card>
  )
}

/** Borderless dropdown with a leading chevron, used in the chart headers. */
function InlineSelect({ children, className, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { 'aria-label': string; children: ReactNode }) {
  return (
    <span className={cn('relative inline-flex items-center', className)}>
      <ChevronDown className="pointer-events-none absolute left-0 size-4 text-ink" aria-hidden />
      <select
        className="max-w-44 cursor-pointer appearance-none truncate rounded-md bg-transparent py-1 pr-1 pl-5 text-xs font-medium text-ink outline-none hover:bg-surface focus-visible:ring-2 focus-visible:ring-primary/20"
        {...rest}
      >
        {children}
      </select>
    </span>
  )
}

function ChartCard({ title, action, children, empty, error }: { title: string; action?: ReactNode; children: ReactNode; empty?: boolean; error?: Loadable & { error?: unknown } }) {
  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-medium text-ink">{title}</h2>
        {action}
      </div>
      {error?.isError ? (
        <ErrorState error={error.error} onRetry={() => error.refetch()} />
      ) : empty ? (
        <EmptyState compact title="No data for this period yet" />
      ) : (
        <div className="h-[220px]">{children}</div>
      )}
    </Card>
  )
}

const ChartSkeleton = () => <div className="h-[220px] animate-pulse rounded-lg bg-surface" />

function TasksCompletedChart({ tasks, query }: { tasks?: Row; query: Loadable & { error?: unknown } }) {
  const rows = monthsOf(tasks).map((p) => ({ month: p.month, completed: num(p.completed_tasks) }))
  const onTime = isObj(tasks?.summary) ? tasks.summary.on_time_completion_rate : undefined
  return (
    <ChartCard
      title="Task Completion vs Deadline"
      action={onTime != null && <span className="rounded-full bg-success-soft px-2.5 py-1 text-[11px] font-medium text-success">{Math.round(num(onTime))}% finished on time</span>}
      empty={!!tasks && rows.every((r) => r.completed === 0)}
      error={query}
    >
      {!tasks ? (
        <ChartSkeleton />
      ) : (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#e9e9ea" />
            <XAxis dataKey="month" {...AXIS} />
            <YAxis allowDecimals={false} {...AXIS} />
            <Tooltip {...TOOLTIP} formatter={(v) => [v, 'Tasks completed']} cursor={{ fill: '#f7f8fa' }} />
            <Bar dataKey="completed" fill="#005afb" radius={[3, 3, 0, 0]} maxBarSize={26} animationDuration={400} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  )
}

/** Share of all tasks finished by the end of each month: cumulative completed ÷ cumulative created. */
function cumulativeProgress(points: MonthPoint[]) {
  return points.reduce<{ month?: string; progress: number; created: number; completed: number }[]>((acc, p) => {
    const prev = acc.at(-1)
    const created = (prev?.created ?? 0) + num(p.created_tasks)
    const completed = (prev?.completed ?? 0) + num(p.completed_tasks)
    acc.push({ month: p.month, created, completed, progress: created ? Math.round((completed / created) * 100) : 0 })
    return acc
  }, [])
}

/**
 * "All projects" plots the share of tasks finished so far, month by month
 * (cumulative completed ÷ cumulative created). A single project uses its own progress history.
 */
function ProjectsProgressChart({ tasks, query }: { tasks?: Row; query: Loadable & { error?: unknown } }) {
  const gradientId = useId()
  const projects = useProjectOptions()
  const [projectId, setProjectId] = useState<ID | null>(null)
  const project = useQuery({
    queryKey: ['project', projectId, 'chart', 'year'],
    queryFn: () => projectsApi.chart(projectId!, { period: 'year' }),
    enabled: projectId != null,
  })

  const rows: { month?: string; progress: number }[] =
    projectId == null
      ? cumulativeProgress(monthsOf(tasks))
      : monthsOf(project.data).map((p) => ({ month: p.month, progress: Math.round(num(p.progress_percentage)) }))
  const loading = projectId == null ? !tasks : project.isPending

  return (
    <ChartCard
      title="Projects Progress"
      action={
        <InlineSelect aria-label="Project" value={projectId ?? ''} onChange={(e) => setProjectId(e.target.value ? Number(e.target.value) : null)}>
          <option value="">All Projects</option>
          {projects.data?.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </InlineSelect>
      }
      empty={!loading && rows.every((r) => r.progress === 0)}
      error={projectId == null ? query : project}
    >
      {loading ? (
        <ChartSkeleton />
      ) : (
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={rows} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4cc26b" stopOpacity={0.45} />
                <stop offset="100%" stopColor="#4cc26b" stopOpacity={0.12} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="#e9e9ea" />
            <XAxis dataKey="month" {...AXIS} />
            <YAxis domain={[0, 100]} {...AXIS} />
            <Tooltip {...TOOLTIP} formatter={(v) => [`${v}%`, projectId == null ? 'Tasks done so far' : 'Progress']} />
            <Area type="monotone" dataKey="progress" stroke="none" fill={`url(#${gradientId})`} fillOpacity={1} animationDuration={400} />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  )
}

/** Tasks a person completed each month. Managers can look at anyone; others see themselves. */
function WorkerActivityChart() {
  const { user } = useAuth()
  const canPick = useCanManage()
  const users = useUserOptions(canPick)
  const [userId, setUserId] = useState<ID | null>(null)
  const report = useQuery({ queryKey: ['reports', 'users', userId ?? 'me'], queryFn: () => reportsApi.user(userId ?? undefined) })
  const rows = monthsOf(report.data).map((p) => ({ month: p.month, completed: num(p.completed_tasks) }))

  return (
    <ChartCard
      title="Worker Activity Rate"
      action={
        canPick ? (
          <InlineSelect aria-label="Worker" value={userId ?? ''} onChange={(e) => setUserId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">{user?.name ? `${user.name} (you)` : 'You'}</option>
            {users.data
              ?.filter((u) => u.id !== user?.id)
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
          </InlineSelect>
        ) : (
          <span className="text-xs font-medium text-ink">Monthly</span>
        )
      }
      empty={!report.isPending && rows.every((r) => r.completed === 0)}
      error={report}
    >
      {report.isPending ? (
        <ChartSkeleton />
      ) : (
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#e9e9ea" />
            <XAxis dataKey="month" {...AXIS} />
            <YAxis allowDecimals={false} {...AXIS} />
            <Tooltip {...TOOLTIP} formatter={(v) => [v, 'Tasks completed']} />
            <Line type="monotone" dataKey="completed" stroke="#005afb" strokeWidth={3} dot={false} activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }} animationDuration={400} />
          </LineChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  )
}

type ReportType = 'projects' | 'tasks' | 'teams' | 'worker'
const REPORT_TYPES: { value: ReportType; label: string }[] = [
  { value: 'projects', label: 'Projects report' },
  { value: 'tasks', label: 'Tasks report' },
  { value: 'teams', label: 'Teams report' },
  { value: 'worker', label: 'My productivity report' },
]

const csvCell = (v: unknown) => {
  const s = v == null ? '' : Array.isArray(v) ? v.join('; ') : isObj(v) ? JSON.stringify(v) : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const csvTable = (rows: Row[]) => {
  if (!rows.length) return ['(no rows)']
  const cols = Object.keys(rows[0])
  return [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))]
}
const csvPairs = (title: string, obj: unknown) =>
  isObj(obj) ? [title, ...Object.entries(obj).map(([k, v]) => `${csvCell(k)},${csvCell(v)}`), ''] : []

/** Turns a report response into CSV sections: summaries as key/value pairs, lists as tables. */
function reportToCsv(data: Row): string[] {
  const out: string[] = []
  for (const [key, value] of Object.entries(data)) {
    if (key === 'filter') continue
    if (key === 'chart' && isObj(value) && Array.isArray(value.data)) out.push('Monthly', ...csvTable(value.data as Row[]), '')
    else if (Array.isArray(value)) out.push(key, ...csvTable(value.filter(isObj)), '')
    else if (isObj(value)) out.push(...csvPairs(key, value))
  }
  return out
}

/**
 * The API has no endpoint for submitting reports, so this builds the chosen report
 * for the chosen dates from the reports API and downloads it as a CSV file.
 */
function DetailedReportForm() {
  const [form, setForm] = useState({ type: '' as ReportType | '', note: '', from: '', to: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!form.type) return setError('Choose a report type.')
    if (!!form.from !== !!form.to) return setError('Pick both a start and an end date, or neither for this year.')
    if (form.from && form.to && form.from > form.to) return setError('The start date must be before the end date.')
    setError('')
    setBusy(true)
    try {
      const params = form.from ? { period: 'custom', from: form.from, to: form.to } : { period: 'year', year: new Date().getFullYear() }
      const fetchers: Record<ReportType, () => Promise<unknown>> = {
        projects: () => reportsApi.projects(params),
        tasks: () => reportsApi.tasks(params),
        teams: () => reportsApi.teams(params),
        worker: () => reportsApi.user(undefined, params),
      }
      const data = (await fetchers[form.type]()) as Row
      const label = REPORT_TYPES.find((t) => t.value === form.type)!.label
      const lines = [
        csvCell(`CollabSpace — ${label}`),
        `Period,${form.from ? `${form.from} to ${form.to}` : `Year ${params.year}`}`,
        `Generated,${csvCell(new Date().toLocaleString())}`,
        ...(form.note.trim() ? [`Note,${csvCell(form.note.trim())}`] : []),
        '',
        ...reportToCsv(data),
      ]
      // BOM so Excel opens it as UTF-8 (names may contain Arabic).
      const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${form.type}-report-${form.from || params.year}${form.to ? `_${form.to}` : ''}.csv`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      toast.success(`${label} downloaded`)
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't build the report."))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-lg font-medium text-ink">Submit a detailed report</h2>
        <Download className="size-5 text-primary" aria-hidden />
      </div>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2" noValidate>
        <Select label="Report type" value={form.type} onChange={set('type')} wrapperClassName="sm:col-span-2 [&>label]:sr-only" aria-label="Report type">
          <option value="">Select Report Type</option>
          {REPORT_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </Select>
        <Textarea label="Note" rows={1} value={form.note} onChange={set('note')} placeholder="Add Note" wrapperClassName="sm:col-span-2 [&>label]:sr-only" />
        <Input label="Start date" type="date" value={form.from} onChange={set('from')} max={form.to || undefined} wrapperClassName="[&>label]:sr-only" aria-label="Start date" />
        <Input label="End date" type="date" value={form.to} onChange={set('to')} min={form.from || undefined} wrapperClassName="[&>label]:sr-only" aria-label="End date" />
        <div className="flex items-center justify-between gap-3 sm:col-span-2">
          <p className={cn('text-[11px]', error ? 'text-danger' : 'text-body')} role={error ? 'alert' : undefined}>
            {error || 'Downloads the report as a CSV file. Leave the dates empty for this year.'}
          </p>
          <Button type="submit" loading={busy} className="shrink-0 rounded-full px-6">
            Submit
          </Button>
        </div>
      </form>
    </Card>
  )
}

export function ReportsPage() {
  useDocumentTitle('Reports')
  const tasks = useQuery({ queryKey: ['reports', 'tasks'], queryFn: () => reportsApi.tasks() })
  const projects = useQuery({ queryKey: ['reports', 'projects'], queryFn: () => reportsApi.projects() })
  const teams = useQuery({ queryKey: ['reports', 'teams'], queryFn: () => reportsApi.teams() })

  const taskSummary = isObj(tasks.data?.summary) ? tasks.data.summary : {}
  const projectSummary = isObj(projects.data?.summary) ? projects.data.summary : {}
  const teamRows = (Array.isArray(teams.data?.teams) ? teams.data.teams : []).filter(isObj)
  const teamSummary = isObj(teams.data?.summary) ? teams.data.summary : {}
  const teamTotal = teamRows.reduce((s, t) => s + num(t.total_tasks), 0)
  const teamDone = teamRows.reduce((s, t) => s + num(t.completed_tasks), 0)

  // Month-over-month change in completed tasks (the API gives monthly counts).
  const months = monthsOf(tasks.data)
  const thisMonth = num(months.at(-1)?.completed_tasks)
  const lastMonth = num(months.at(-2)?.completed_tasks)
  const delta = thisMonth - lastMonth

  return (
    <div className="space-y-5">
      <h1 className="sr-only">Reports</h1>
      <div className="grid gap-5 md:grid-cols-3">
        <KpiCard
          title="Task Completion Rate"
          query={tasks}
          value={() => pct(taskSummary.completion_rate)}
          sub={() =>
            months.length > 1 ? (
              <>
                <span className={delta >= 0 ? 'text-success' : 'text-danger'}>
                  {delta >= 0 ? '+' : ''}
                  {delta}
                </span>{' '}
                tasks completed vs last month
              </>
            ) : (
              <span className="text-body">{num(taskSummary.completed_tasks)} completed</span>
            )
          }
        />
        <KpiCard
          title="Projects Completion Rate"
          query={projects}
          value={() => pct(projectSummary.average_completion_rate)}
          sub={() => (
            <>
              <span className="text-success">{num(projectSummary.completed_projects)}</span> of {num(projectSummary.total_projects)} projects completed
              {num(projectSummary.delayed_projects) > 0 && (
                <>
                  {' · '}
                  <span className="text-danger">{num(projectSummary.delayed_projects)} delayed</span>
                </>
              )}
            </>
          )}
        />
        <KpiCard
          title="Teams Activity Rate"
          query={teams}
          value={() => pct(teamTotal ? (teamDone / teamTotal) * 100 : 0)}
          sub={() => (
            <>
              {teamDone} of {teamTotal} team tasks done · {num(teamSummary.total_members)} members
            </>
          )}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <TasksCompletedChart tasks={tasks.data} query={tasks} />
        <ProjectsProgressChart tasks={tasks.data} query={tasks} />
        <WorkerActivityChart />
        <DetailedReportForm />
      </div>
    </div>
  )
}
