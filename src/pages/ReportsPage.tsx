import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AutoChart } from '@/components/AutoChart'
import { Badge, Card, CardHeader, EmptyState, PageHeader, ProgressBar, QueryState, Table, Tabs } from '@/components/ui/Misc'
import { useDocumentTitle } from '@/lib/hooks'
import { reportsApi } from '@/lib/services'
import { formatDate, humanize, isObj, num } from '@/lib/utils'

type Tab = 'projects' | 'tasks' | 'teams'
type Row = Record<string, unknown>

const str = (v: unknown) => (typeof v === 'string' ? v : isObj(v) && typeof v.value === 'string' ? v.value : undefined)

function SummaryTiles({ summary }: { summary: unknown }) {
  if (!isObj(summary)) return null
  const entries = Object.entries(summary).filter(([, v]) => typeof v === 'number' || (typeof v === 'string' && v !== '' && !Number.isNaN(Number(v))))
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {entries.map(([key, value]) => {
        const isRate = /rate|percentage/.test(key)
        return (
          <Card key={key} className="px-5 py-4">
            <p className="truncate text-[13px] text-body">{humanize(key)}</p>
            <p className="mt-1.5 text-[28px] leading-8 font-semibold tracking-tight tabular-nums">
              {isRate ? `${Math.round(num(value))}%` : num(value).toLocaleString()}
            </p>
          </Card>
        )
      })}
    </div>
  )
}

function ProjectsReport() {
  const query = useQuery({ queryKey: ['reports', 'projects'], queryFn: reportsApi.projects })
  return (
    <QueryState query={query}>
      {(d) => {
        const projects = (Array.isArray(d.projects) ? d.projects : []) as Row[]
        return (
          <div className="space-y-5">
            <SummaryTiles summary={d.summary} />
            <Card>
              <CardHeader title="Projects over time" />
              <div className="px-3 pb-4">
                <AutoChart data={d.chart} />
              </div>
            </Card>
            <Card>
              <CardHeader title="All projects" />
              {projects.length === 0 ? (
                <EmptyState compact title="No projects to report on" />
              ) : (
                <Table head={['Project', 'Status', 'Priority', 'Progress', 'Tasks', 'Deadline']}>
                  {projects.map((p) => (
                    <tr key={String(p.id)}>
                      <td>
                        <Link to={`/projects/${p.id}`} className="font-medium text-ink hover:text-primary">
                          {String(p.name)}
                        </Link>
                      </td>
                      <td>
                        <Badge>{str(p.status)}</Badge>
                      </td>
                      <td>
                        <Badge>{str(p.priority)}</Badge>
                      </td>
                      <td>
                        <div className="flex w-36 items-center gap-2">
                          <ProgressBar value={num(p.progress_percentage)} />
                          <span className="w-9 text-right text-xs text-body tabular-nums">{Math.round(num(p.progress_percentage))}%</span>
                        </div>
                      </td>
                      <td className="text-body tabular-nums">
                        {num(p.completed_tasks_count)} / {num(p.tasks_count)}
                      </td>
                      <td className="whitespace-nowrap">
                        <span className={p.is_delayed ? 'font-medium text-danger' : 'text-body'}>
                          {formatDate(str(p.deadline))}
                          {p.is_delayed ? ' · delayed' : ''}
                        </span>
                      </td>
                    </tr>
                  ))}
                </Table>
              )}
            </Card>
          </div>
        )
      }}
    </QueryState>
  )
}

function TasksReport() {
  const query = useQuery({ queryKey: ['reports', 'tasks'], queryFn: reportsApi.tasks })
  return (
    <QueryState query={query}>
      {(d) => (
        <div className="space-y-5">
          <SummaryTiles summary={d.summary} />
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader title="Tasks by status" />
              <div className="px-3 pb-4">
                <AutoChart data={d.by_status} height={220} />
              </div>
            </Card>
            <Card>
              <CardHeader title="Tasks by priority" />
              <div className="px-3 pb-4">
                <AutoChart data={d.by_priority} height={220} />
              </div>
            </Card>
          </div>
          <Card>
            <CardHeader title="Task flow over time" />
            <div className="px-3 pb-4">
              <AutoChart data={d.chart} type="area" />
            </div>
          </Card>
        </div>
      )}
    </QueryState>
  )
}

function TeamsReport() {
  const query = useQuery({ queryKey: ['reports', 'teams'], queryFn: reportsApi.teams })
  return (
    <QueryState query={query}>
      {(d) => {
        const teams = (Array.isArray(d.teams) ? d.teams : []) as Row[]
        return (
          <div className="space-y-5">
            <SummaryTiles summary={d.summary} />
            <Card>
              <CardHeader title="Workload by team" />
              <div className="px-3 pb-4">
                <AutoChart
                  data={teams.map((t) => ({ name: String(t.team_name), completed: num(t.completed_tasks), pending: num(t.pending_tasks) }))}
                />
              </div>
            </Card>
            <Card>
              <CardHeader title="Team performance" />
              {teams.length === 0 ? (
                <EmptyState compact title="No teams to report on" />
              ) : (
                <Table head={['Team', 'Members', 'Active projects', 'Tasks done', 'Completion', 'Workload share']}>
                  {teams.map((t) => (
                    <tr key={String(t.team_id)}>
                      <td>
                        <Link to={`/teams/${t.team_id}`} className="font-medium text-ink hover:text-primary">
                          {String(t.team_name)}
                        </Link>
                      </td>
                      <td className="text-body tabular-nums">{num(t.members_count)}</td>
                      <td className="text-body tabular-nums">{num(t.active_projects_count)}</td>
                      <td className="text-body tabular-nums">
                        {num(t.completed_tasks)} / {num(t.total_tasks)}
                      </td>
                      <td>
                        <div className="flex w-36 items-center gap-2">
                          <ProgressBar value={num(t.completion_rate)} />
                          <span className="w-9 text-right text-xs text-body tabular-nums">{Math.round(num(t.completion_rate))}%</span>
                        </div>
                      </td>
                      <td className="text-body tabular-nums">{Math.round(num(t.workload_share_percentage))}%</td>
                    </tr>
                  ))}
                </Table>
              )}
            </Card>
          </div>
        )
      }}
    </QueryState>
  )
}

export function ReportsPage() {
  useDocumentTitle('Reports')
  const [tab, setTab] = useState<Tab>('projects')
  return (
    <>
      <PageHeader title="Reports" subtitle="Delivery, workload and performance across the workspace." />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'projects', label: 'Projects' },
          { value: 'tasks', label: 'Tasks' },
          { value: 'teams', label: 'Teams' },
        ]}
      />
      {tab === 'projects' && <ProjectsReport />}
      {tab === 'tasks' && <TasksReport />}
      {tab === 'teams' && <TeamsReport />}
    </>
  )
}
