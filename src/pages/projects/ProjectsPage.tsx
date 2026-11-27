import { useQuery } from '@tanstack/react-query'
import { CalendarDays, FolderKanban, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { FilterSelect } from '@/components/ui/Form'
import { Badge, Card, EmptyState, PageHeader, Pagination, ProgressBar, QueryState, SearchInput } from '@/components/ui/Misc'
import { useDebounced, useDocumentTitle } from '@/lib/hooks'
import { projectsApi } from '@/lib/services'
import { useCanManage } from '@/context/AuthContext'
import { formatDate, num } from '@/lib/utils'
import { ProjectFormModal } from '@/pages/projects/ProjectFormModal'
import { PROJECT_STATUSES } from '@/types'

export function ProjectsPage() {
  useDocumentTitle('Projects')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [creating, setCreating] = useState(false)
  const q = useDebounced(search)

  const params = { search: q, status, page }
  const query = useQuery({ queryKey: ['projects', params], queryFn: () => projectsApi.list(params) })
  const filtered = !!q || !!status
  const canManage = useCanManage()
  const newButton = canManage && (
    <Button onClick={() => setCreating(true)}>
      <Plus className="size-4" /> New project
    </Button>
  )

  return (
    <>
      <PageHeader title="Projects" subtitle="Plan, track and deliver work with your teams." actions={newButton} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchInput
          aria-label="Search projects"
          placeholder="Search projects…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(1)
          }}
          className="w-full sm:w-72"
        />
        <FilterSelect
          aria-label="Filter by status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value)
            setPage(1)
          }}
        >
          <option value="">All statuses</option>
          {PROJECT_STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </FilterSelect>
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
              action={!filtered && newButton}
            />
          </Card>
        }
      >
        {({ items, meta }) => (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((p) => (
                <Link key={p.id} to={`/projects/${p.id}`} className="group">
                  <Card className="flex h-full flex-col p-5 transition-shadow group-hover:shadow-pop">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="line-clamp-1 text-[15px] font-semibold text-ink group-hover:text-primary">{p.name}</h2>
                      <Badge>{p.status}</Badge>
                    </div>
                    <p className="mt-1.5 line-clamp-2 min-h-10 text-[13px] leading-5 text-body">
                      {p.description || 'No description provided.'}
                    </p>
                    <div className="mt-4">
                      <div className="mb-1.5 flex justify-between text-xs text-body">
                        <span>Progress</span>
                        <span className="tabular-nums">{Math.round(num(p.progress_percentage))}%</span>
                      </div>
                      <ProgressBar value={num(p.progress_percentage)} />
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-line pt-3.5 text-xs text-body">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays className="size-3.5" aria-hidden />
                        Due {formatDate(p.deadline)}
                      </span>
                      <Badge>{p.priority}</Badge>
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
            <Pagination meta={meta} onPage={setPage} />
          </>
        )}
      </QueryState>

      <ProjectFormModal open={creating} onClose={() => setCreating(false)} />
    </>
  )
}
