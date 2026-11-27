import { FolderKanban, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { TaskBoard } from '@/components/TaskBoard'
import { TaskFormModal } from '@/components/TaskFormModal'
import { Button } from '@/components/ui/Button'
import { PillSelect } from '@/components/ui/Form'
import { Card, EmptyState, QueryState } from '@/components/ui/Misc'
import { useAuth, useCanManage } from '@/context/AuthContext'
import { useDebounced, useDocumentTitle } from '@/lib/hooks'
import { useProjectOptions } from '@/lib/options'

type Scope = 'all' | 'mine'

/** Task board for one project at a time, with search and a "my tasks" filter. */
export function TasksPage() {
  useDocumentTitle('Tasks')
  const { user } = useAuth()
  const canManage = useCanManage()
  const projects = useProjectOptions()
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const q = useDebounced(search, 200)
  const scope: Scope = params.get('scope') === 'mine' ? 'mine' : 'all'

  // The selection lives in the URL so the board survives a reload and can be linked to.
  const update = (key: string, value: string | null) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true },
    )

  return (
    <QueryState
      query={projects}
      isEmpty={(items) => items.length === 0}
      empty={
        <Card>
          <EmptyState icon={FolderKanban} title="No projects yet" message="Tasks live inside projects. Create or join a project to start adding tasks." />
        </Card>
      }
    >
      {(items) => {
        const project = items.find((p) => String(p.id) === params.get('project')) ?? items[0]
        return (
          <>
            <div className="mb-6 flex flex-wrap items-center gap-3">
              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink" aria-hidden />
                <input
                  type="search"
                  aria-label="Search tasks"
                  placeholder="Search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-10 w-full rounded-full border border-transparent bg-[#ececee] pr-3 pl-10 text-[13px] text-ink outline-none placeholder:text-ink focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
                />
              </div>
              <PillSelect aria-label="Project" value={project.id} onChange={(e) => update('project', e.target.value)} className="w-44">
                {items.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </PillSelect>
              <PillSelect aria-label="Whose tasks" value={scope} onChange={(e) => update('scope', e.target.value === 'mine' ? 'mine' : null)} className="w-36">
                <option value="all">All Tasks</option>
                <option value="mine">My Tasks</option>
              </PillSelect>
              {canManage && (
                <Button onClick={() => setCreating(true)} className="h-10 rounded-full px-5 sm:ml-auto">
                  Create Task <Plus className="size-4" />
                </Button>
              )}
            </div>

            <TaskBoard key={project.id} projectId={project.id} search={q} assigneeId={scope === 'mine' ? (user?.id ?? null) : null} />
            <TaskFormModal open={creating} onClose={() => setCreating(false)} projectId={project.id} />
          </>
        )
      }}
    </QueryState>
  )
}
