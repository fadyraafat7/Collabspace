import { useQuery } from '@tanstack/react-query'
import { ClipboardList, FileText, FolderKanban, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { PillSelect } from '@/components/ui/Form'
import { AvatarStack, Card, EmptyState, Pagination, QueryState } from '@/components/ui/Misc'
import { useCanManage } from '@/context/AuthContext'
import { useDebounced, useDocumentTitle } from '@/lib/hooks'
import { projectsApi } from '@/lib/services'
import { cn, num, toDateInput } from '@/lib/utils'
import { ProjectFormModal } from '@/pages/projects/ProjectFormModal'
import { PROJECT_STATUSES, type Project } from '@/types'

const statusColor: Record<string, string> = {
  pending: 'text-warning',
  'in progress': 'text-primary',
  'on hold': 'text-danger',
  completed: 'text-success',
  cancelled: 'text-body',
}
const priorityColor: Record<string, string> = {
  critical: 'font-semibold text-danger',
  high: 'text-danger',
  medium: 'text-warning',
  low: 'text-success',
}
const colorOf = (map: Record<string, string>, value?: string) => map[(value ?? '').toLowerCase()] ?? 'text-body'

// Each project gets a stable tint for its icon tile.
const iconTints = ['bg-violet-soft text-violet', 'bg-success-soft text-success', 'bg-primary-soft text-primary', 'bg-warning-soft text-warning', 'bg-danger-soft text-danger']

function ProjectRow({ project: p }: { project: Project }) {
  const navigate = useNavigate()
  const files = num(p.files_count)
  const teams = p.teams ?? []
  return (
    <tr
      onClick={() => navigate(`/projects/${p.id}`)}
      className="group cursor-pointer bg-white shadow-card transition-shadow hover:shadow-pop [&>td]:px-4 [&>td]:py-3.5 [&>td:first-child]:rounded-l-xl [&>td:last-child]:rounded-r-xl"
    >
      <td>
        <div className="flex items-center gap-3">
          <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full', iconTints[p.id % iconTints.length])}>
            <ClipboardList className="size-4" aria-hidden />
          </span>
          <Link
            to={`/projects/${p.id}`}
            onClick={(e) => e.stopPropagation()}
            className="max-w-56 truncate font-medium text-ink group-hover:text-primary"
          >
            {p.name}
          </Link>
        </div>
      </td>
      <td className="whitespace-nowrap text-ink">{toDateInput(p.start_date) || '—'}</td>
      <td className="whitespace-nowrap text-ink">{toDateInput(p.deadline) || '—'}</td>
      <td className={cn('whitespace-nowrap', colorOf(statusColor, p.status))}>{p.status ?? '—'}</td>
      <td className="whitespace-nowrap text-ink">
        <span className="inline-flex items-center gap-2">
          <FileText className="size-4 text-warning" aria-hidden />
          {files} {files === 1 ? 'File' : 'Files'}
        </span>
      </td>
      <td>
        {teams.length ? (
          <span title={teams.map((t) => t.name).join(', ')}>
            <AvatarStack people={teams} max={4} />
          </span>
        ) : (
          <span className="text-muted">—</span>
        )}
      </td>
      <td className={cn('whitespace-nowrap', colorOf(priorityColor, p.priority))}>{p.priority ?? '—'}</td>
    </tr>
  )
}

export function ProjectsPage() {
  useDocumentTitle('Projects')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest')
  const [page, setPage] = useState(1)
  const [creating, setCreating] = useState(false)
  const q = useDebounced(search)

  const params = { search: q, status, sort, page }
  const query = useQuery({ queryKey: ['projects', params], queryFn: () => projectsApi.list(params), placeholderData: (prev) => prev })
  const filtered = !!q || !!status
  const canManage = useCanManage()
  const addButton = canManage && (
    <Button onClick={() => setCreating(true)} className="h-11 rounded-full px-5">
      Add Project <Plus className="size-4" />
    </Button>
  )

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] font-semibold tracking-tight text-ink">All Projects</h1>
        {addButton}
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink" aria-hidden />
          <input
            type="search"
            aria-label="Search projects"
            placeholder="Search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            className="h-10 w-full rounded-full border border-transparent bg-white pr-3 pl-10 text-[13px] text-ink shadow-card outline-none placeholder:text-ink focus:border-primary focus:ring-2 focus:ring-primary/10"
          />
        </div>
        <div className="flex gap-3 sm:ml-auto">
          <PillSelect
            aria-label="Filter by status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value)
              setPage(1)
            }}
            className="w-36"
          >
            <option value="">All Projects</option>
            {PROJECT_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </PillSelect>
          <PillSelect
            aria-label="Sort projects"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as 'newest' | 'oldest')
              setPage(1)
            }}
            className="w-32"
          >
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
          </PillSelect>
        </div>
      </div>

      <QueryState
        query={query}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <Card>
            <EmptyState
              icon={FolderKanban}
              title={filtered ? 'No projects match these filters' : 'No projects yet'}
              message={filtered ? 'Try a different search or status.' : canManage ? 'Create your first project to start organising work.' : 'Projects you are added to will show up here.'}
              action={!filtered && addButton}
            />
          </Card>
        }
      >
        {({ items, meta }) => (
          <>
            <div className="scrollbar-thin -mx-1 overflow-x-auto px-1 pb-2">
              <table className="w-full min-w-[860px] border-separate border-spacing-y-3 text-left text-sm">
                <thead>
                  <tr className="text-[15px] text-ink">
                    {['Project Name', 'Start Date', 'Deadline', 'Status', 'Files', 'Teams', 'Priority'].map((h) => (
                      <th key={h} className="border-b border-ink/15 px-4 pt-1 pb-3.5 font-medium whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {items.map((p) => (
                    <ProjectRow key={p.id} project={p} />
                  ))}
                </tbody>
              </table>
            </div>
            {meta && meta.last_page > 1 && (
              <Card className="mt-2">
                <Pagination meta={meta} onPage={setPage} />
              </Card>
            )}
          </>
        )}
      </QueryState>

      <ProjectFormModal open={creating} onClose={() => setCreating(false)} />
    </>
  )
}
