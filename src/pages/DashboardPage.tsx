import { useQuery } from '@tanstack/react-query'
import {
  Bot,
  BriefcaseBusiness,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  Clock3,
  Download,
  FileText,
  FolderKanban,
  ListChecks,
  SendHorizontal,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { AutoChart } from '@/components/AutoChart'
import { FilterSelect } from '@/components/ui/Form'
import { Avatar, AvatarStack, Badge, Card, EmptyState, QueryState, Spinner } from '@/components/ui/Misc'
import { getErrorMessage } from '@/lib/api'
import { useDocumentTitle, useMut } from '@/lib/hooks'
import { dashboardApi, filesApi, miscApi } from '@/lib/services'
import { cn, formatDate, formatTime, isObj, num, timeAgo } from '@/lib/utils'
import type { Dashboard, FileItem, Meeting, Task, Team } from '@/types'

const PERIODS = [
  { value: 'year', label: 'This Year' },
  { value: '6_months', label: 'Last 6 months' },
  { value: '3_months', label: 'Last 3 months' },
  { value: '30_days', label: 'Last 30 days' },
  { value: '7_days', label: 'Last 7 days' },
]

type Tone = 'amber' | 'blue' | 'green' | 'violet' | 'teal'

const TONES: Record<Tone, { chip: string; bar: string; track: string }> = {
  amber: { chip: 'bg-[#fff1d6] text-[#f59e0b]', bar: 'bg-[#f59e0b]', track: 'bg-[#fff1d6]' },
  blue: { chip: 'bg-primary-soft text-primary', bar: 'bg-primary', track: 'bg-primary-soft' },
  green: { chip: 'bg-[#e3f5e6] text-[#28a745]', bar: 'bg-[#28a745]', track: 'bg-[#e3f5e6]' },
  violet: { chip: 'bg-[#f3e6f5] text-[#7b2d8e]', bar: 'bg-[#7b2d8e]', track: 'bg-[#f3e6f5]' },
  teal: { chip: 'bg-[#dcf7f3] text-[#0fb5a6]', bar: 'bg-[#0fb5a6]', track: 'bg-[#dcf7f3]' },
}
const PROJECT_TONES: Tone[] = ['violet', 'teal', 'blue', 'amber', 'green']

function Bar({ value, tone = 'blue', className }: { value: number; tone?: Tone; className?: string }) {
  const v = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0))
  return (
    <div role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} className={cn('h-1.5 w-full overflow-hidden rounded-full', TONES[tone].track, className)}>
      <div className={cn('h-full rounded-full', TONES[tone].bar)} style={{ width: `${v}%` }} />
    </div>
  )
}

function Panel({ title, to, action, className, children }: { title: string; to?: string; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <Card className={cn('flex min-w-0 flex-col p-4', className)}>
      <div className="mb-3.5 flex items-center justify-between gap-3">
        <h2 className="text-lg font-medium text-ink">{title}</h2>
        {action}
        {to && (
          <Link to={to} className="text-xs font-medium whitespace-nowrap text-primary hover:underline">
            View All
          </Link>
        )}
      </div>
      {children}
    </Card>
  )
}

function StatCard({ title, value, total, icon: Icon, tone }: { title: string; value: number; total: number; icon: LucideIcon; tone: Tone }) {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-medium text-ink">{title}</h2>
        <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-full', TONES[tone].chip)}>
          <Icon className="size-[18px]" aria-hidden />
        </span>
      </div>
      <p className="text-[28px] leading-9 font-semibold text-ink tabular-nums">{value.toLocaleString()}</p>
      <p className="mt-1 mb-2 text-right text-[11px] text-body tabular-nums">
        {value}/{total}
      </p>
      <Bar value={total ? (value / total) * 100 : 0} tone={tone} />
    </Card>
  )
}

/** Half-circle gauge with a needle, 0–100. */
function Gauge({ value }: { value: number }) {
  const f = Math.max(0, Math.min(100, value)) / 100
  const [cx, cy, r] = [44, 44, 36]
  const at = (frac: number, radius: number) => {
    const a = Math.PI * (1 - frac)
    return [cx + radius * Math.cos(a), cy - radius * Math.sin(a)]
  }
  const [ex, ey] = at(f, r)
  const [nx, ny] = at(f, r - 10)
  return (
    <svg viewBox="0 0 88 52" className="h-14 w-24 shrink-0" aria-hidden>
      <path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`} fill="none" stroke="#e9e9ea" strokeWidth="5" strokeLinecap="round" />
      {f > 0 && <path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${ex} ${ey}`} fill="none" stroke="#161c36" strokeWidth="5" strokeLinecap="round" />}
      <line x1={cx} y1={cy} x2={nx} y2={ny} stroke="#161c36" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx={cx} cy={cy} r="3.5" fill="#fff" stroke="#161c36" strokeWidth="2" />
    </svg>
  )
}

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString()
const dayLabel = (value?: string | null) => {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return sameDay(d, new Date()) ? 'Today' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

// The API has no per-task percentage, so the bar shows how far along the workflow the task is.
const STAGE: Record<string, number> = { Pending: 10, 'In Progress': 50, 'In Review': 80, Completed: 100 }
const PRIORITY_TONE = { Low: 'green', Medium: 'amber', High: 'red', Critical: 'red' } as const

function TaskCards({ tasks }: { tasks: Task[] }) {
  if (!tasks.length) return <EmptyState compact icon={ListChecks} title="No tasks assigned" message="Tasks assigned to you show up here." />
  return (
    <ul className="space-y-3">
      {tasks.slice(0, 3).map((t) => (
        <li key={t.id} className="rounded-xl border border-line p-3">
          <div className="flex items-start justify-between gap-2">
            <Link to={t.project ? `/projects/${t.project.id}?tab=board` : '/tasks'} className="min-w-0 truncate text-sm text-ink hover:text-primary">
              {t.name}
            </Link>
            <Badge tone={t.priority && PRIORITY_TONE[t.priority]}>{t.priority}</Badge>
          </div>
          <div className="mt-3 mb-2 flex items-center justify-between gap-2 text-xs text-ink">
            <span>{t.due_date ? `due ${dayLabel(t.due_date).replace('Today', 'today')}` : 'no due date'}</span>
            <span className="text-body">{t.status}</span>
          </div>
          <Bar value={STAGE[t.status] ?? 0} />
        </li>
      ))}
    </ul>
  )
}

function TeamsPanel({ teams }: { teams: Team[] }) {
  const [teamId, setTeamId] = useState('')
  const team = teams.find((t) => String(t.id) === teamId) ?? teams[0]
  const members = team?.members ?? []
  return (
    <Panel
      title="Teams"
      action={
        teams.length > 0 && (
          <FilterSelect aria-label="Team" value={String(team.id)} onChange={(e) => setTeamId(e.target.value)} className="mr-auto h-7 max-w-32 border-transparent px-1 text-xs">
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </FilterSelect>
        )
      }
    >
      {!team ? (
        <EmptyState compact icon={Users} title="No teams yet" />
      ) : members.length === 0 ? (
        <div className="py-6 text-center text-[13px] text-body">
          {num(team.members_count)} members ·{' '}
          <Link to={`/teams/${team.id}`} className="font-medium text-primary hover:underline">
            Open team
          </Link>
        </div>
      ) : (
        <>
          <div className="mb-2 flex justify-between text-[11px] text-ink">
            <span>Name</span>
            <span>Tasks</span>
          </div>
          <ul className="space-y-3.5">
            {members.slice(0, 6).map((m) => {
              const extra = m as unknown as Record<string, unknown>
              const total = num(extra.total_tasks ?? extra.tasks_total ?? extra.tasks_count, -1)
              const done = num(extra.completed_tasks ?? extra.tasks_completed ?? extra.completed_tasks_count)
              return (
                <li key={m.id} className="flex items-center gap-2.5">
                  <Avatar name={m.name} src={m.avatar_url} size="xs" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs text-ink">
                      {m.name}
                      {m.is_leader && <span className="ml-2 text-[10px] text-body">Leader</span>}
                    </p>
                    {total >= 0 ? <Bar value={total ? (done / total) * 100 : 0} className="mt-1 h-1" /> : <p className="truncate text-[11px] text-body">{m.role_in_team ?? 'Member'}</p>}
                  </div>
                  {total >= 0 && (
                    <span className="text-[11px] text-ink tabular-nums">
                      {done}/{total}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
          <Link to={`/teams/${team.id}`} className="mt-4 text-xs font-medium text-primary hover:underline">
            View team
          </Link>
        </>
      )}
    </Panel>
  )
}

function MeetingCards({ meetings }: { meetings: Meeting[] }) {
  if (!meetings.length) return <EmptyState compact icon={CalendarDays} title="Nothing scheduled" />
  return (
    <ul className="space-y-3">
      {meetings.slice(0, 3).map((m) => (
        <li key={m.id} className="rounded-xl border border-line p-3">
          <div className="flex items-center justify-between gap-2">
            <Link to={`/meetings/${m.id}`} className="min-w-0 truncate text-sm text-ink hover:text-primary">
              {m.title}
            </Link>
            <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] text-ink">
              {dayLabel(m.date ?? m.meeting_date) || formatDate(m.date ?? m.meeting_date)} <CalendarDays className="size-3.5" aria-hidden />
            </span>
          </div>
          <div className="mt-3 flex min-h-6 items-center justify-between gap-2">
            <AvatarStack people={(m.participants ?? []).filter(isObj) as never} max={3} />
            <span className="ml-auto text-xs text-ink tabular-nums">
              {formatTime(m.start_time)} - {formatTime(m.end_time)}
            </span>
          </div>
        </li>
      ))}
    </ul>
  )
}

function RecentFiles({ files }: { files: FileItem[] }) {
  const download = (f: FileItem) => filesApi.download(f).catch((e) => toast.error(getErrorMessage(e, "Couldn't download the file.")))
  if (!files.length) return <EmptyState compact icon={FileText} title="No files yet" />
  return (
    <ul className="divide-y divide-line">
      {files.slice(0, 3).map((f) => (
        <li key={f.id} className="flex items-center gap-3 py-3.5 first:pt-1">
          <FileText className="size-6 shrink-0 text-primary" strokeWidth={1.5} aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] text-ink">{f.name}</p>
            <p className="truncate text-[11px] text-body">
              By {f.uploader?.name ?? (typeof f.uploaded_by === 'string' ? f.uploaded_by : f.uploaded_by?.name) ?? 'Unknown'} • {timeAgo(f.created_at)}
            </p>
          </div>
          <button onClick={() => download(f)} aria-label={`Download ${f.name}`} className="flex size-8 shrink-0 items-center justify-center rounded-full text-ink hover:bg-surface">
            <Download className="size-4" />
          </button>
        </li>
      ))}
    </ul>
  )
}

function AskAi() {
  const [text, setText] = useState('')
  const ask = useMut((q: string) => miscApi.askAi(q), { silent: true })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim() || ask.isPending) return
    ask.mutate(text.trim(), { onSuccess: () => setText(''), onError: (err) => toast.error(getErrorMessage(err)) })
  }
  return (
    <Card className="flex min-w-0 flex-col bg-linear-to-b from-surface to-white p-4">
      <h2 className="text-lg font-medium text-ink">Ask AI</h2>
      <div className="scrollbar-thin flex max-h-56 min-h-32 flex-1 flex-col items-center justify-center gap-3 overflow-y-auto py-4 text-center" aria-live="polite">
        {ask.isPending ? (
          <Spinner />
        ) : ask.data ? (
          <p className="w-full text-left text-[13px] leading-relaxed whitespace-pre-wrap text-ink">{ask.data.answer}</p>
        ) : (
          <>
            <Bot className="size-10 text-primary" strokeWidth={1.5} aria-hidden />
            <p className="text-sm text-ink">ask me anything about...</p>
          </>
        )}
      </div>
      <form onSubmit={submit} className="relative rounded-xl bg-surface">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && submit(e)}
          rows={3}
          aria-label="Ask AI"
          placeholder="ask me anything about..."
          className="block w-full resize-none rounded-xl bg-transparent p-3 pr-11 text-xs text-ink outline-none placeholder:text-ink focus:ring-2 focus:ring-primary/20"
        />
        <button type="submit" aria-label="Send" disabled={!text.trim() || ask.isPending} className="absolute right-2.5 bottom-2.5 flex size-8 items-center justify-center rounded-full text-ink hover:bg-white disabled:opacity-40">
          <SendHorizontal className="size-[18px]" />
        </button>
      </form>
    </Card>
  )
}

function Content({ d, period, setPeriod }: { d: Dashboard; period: string; setPeriod: (p: string) => void }) {
  const overview = isObj(d.overview) ? d.overview : {}
  const t = isObj(overview.tasks) ? overview.tasks : {}
  const total = num(t.total)
  const rate = Math.round(num(t.completion_rate, total ? (num(t.completed) / total) * 100 : 0))
  const projects = d.active_projects?.items ?? []

  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      <StatCard title="Pending Tasks" value={num(t.pending)} total={total} icon={Clock3} tone="amber" />
      <StatCard title="In Progress" value={num(t.in_progress)} total={total} icon={ClipboardList} tone="blue" />
      <StatCard title="Completed" value={num(t.completed)} total={total} icon={ClipboardCheck} tone="green" />
      <Card className="flex items-start justify-between gap-3 p-4">
        <div>
          <h2 className="text-lg font-medium text-ink">Completion Rate</h2>
          <p className="text-[28px] leading-9 font-semibold text-ink tabular-nums">{rate}%</p>
          <p className="mt-1 text-[11px] text-body">{num(t.overdue)} overdue</p>
        </div>
        <Gauge value={rate} />
      </Card>

      <Panel
        title="Project overview"
        className="sm:col-span-2"
        action={
          <FilterSelect aria-label="Chart period" value={period} onChange={(e) => setPeriod(e.target.value)} className="h-8 border-transparent text-xs">
            {PERIODS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </FilterSelect>
        }
      >
        <AutoChart data={d.project_overview} type="area" height={230} />
      </Panel>

      <Panel title="Active Projects" to="/projects">
        {projects.length === 0 ? (
          <EmptyState compact icon={FolderKanban} title="No active projects" />
        ) : (
          <ul className="space-y-3">
            {projects.slice(0, 3).map((p, i) => {
              const tone = PROJECT_TONES[i % PROJECT_TONES.length]
              return (
                <li key={p.id}>
                  <Link to={`/projects/${p.id}`} className="group block rounded-xl border border-line p-3">
                    <div className="mb-2.5 flex items-center gap-2.5">
                      <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full', TONES[tone].chip)}>
                        <BriefcaseBusiness className="size-3.5" aria-hidden />
                      </span>
                      <span className="truncate text-sm text-ink group-hover:text-primary">{p.name}</span>
                    </div>
                    <Bar value={num(p.progress)} tone={tone} />
                    <p className="mt-2 text-[11px] text-ink tabular-nums">
                      {p.tasks_total != null ? `Task: ${p.tasks_completed ?? 0} /${p.tasks_total}` : `${Math.round(num(p.progress))}% complete`}
                    </p>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </Panel>

      <Panel title="Recent Files" to="/files">
        <RecentFiles files={d.recent_files?.items ?? []} />
      </Panel>

      <Panel title="Tasks" to="/tasks">
        <TaskCards tasks={d.tasks?.items ?? []} />
      </Panel>
      <TeamsPanel teams={d.teams?.items ?? []} />
      <Panel title="Upcoming meetings" to="/meetings">
        <MeetingCards meetings={d.upcoming_meetings?.items ?? []} />
      </Panel>
      <AskAi />
    </div>
  )
}

export function DashboardPage() {
  useDocumentTitle('Dashboard')
  const [period, setPeriod] = useState('year')
  const query = useQuery({
    queryKey: ['dashboard', period],
    queryFn: () => dashboardApi.get({ period }),
    placeholderData: (prev) => prev,
  })

  return (
    <>
      <h1 className="sr-only">Dashboard</h1>
      <QueryState query={query}>{(d) => <Content d={d} period={period} setPeriod={setPeriod} />}</QueryState>
    </>
  )
}
