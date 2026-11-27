import { useQuery } from '@tanstack/react-query'
import { ListChecks, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { TaskFormModal } from '@/components/TaskFormModal'
import { Button } from '@/components/ui/Button'
import { FilterSelect } from '@/components/ui/Form'
import { ConfirmDialog } from '@/components/ui/Modal'
import { Avatar, Badge, Card, EmptyState, PageHeader, Pagination, QueryState, SearchInput, Table } from '@/components/ui/Misc'
import { useDebounced, useDocumentTitle, useMut } from '@/lib/hooks'
import { tasksApi } from '@/lib/services'
import { useCanManage } from '@/context/AuthContext'
import { formatDate } from '@/lib/utils'
import { PRIORITIES, TASK_STATUSES, type ID, type Task, type TaskStatus } from '@/types'

export function TasksPage() {
  useDocumentTitle('Tasks')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [priority, setPriority] = useState('')
  const [page, setPage] = useState(1)
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<Task | null>(null)
  const [toDelete, setToDelete] = useState<Task | null>(null)
  const q = useDebounced(search)

  const params = { search: q, status, priority, page }
  const query = useQuery({ queryKey: ['tasks', params], queryFn: () => tasksApi.list(params), placeholderData: (prev) => prev })
  const invalidate = [['tasks'], ['kanban'], ['dashboard']]
  const setTaskStatus = useMut((v: { id: ID; status: TaskStatus }) => tasksApi.setStatus(v.id, v.status), { invalidate })
  const remove = useMut((id: ID) => tasksApi.remove(id), { invalidate, success: 'Task deleted', onSuccess: () => setToDelete(null) })

  const filtered = !!q || !!status || !!priority
  const resetPage = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v)
    setPage(1)
  }
  const canManage = useCanManage()
  const newButton = canManage && (
    <Button onClick={() => setCreating(true)}>
      <Plus className="size-4" /> New task
    </Button>
  )

  return (
    <>
      <PageHeader title="Tasks" subtitle="Everything assigned across your projects." actions={newButton} />
      <Card>
        <div className="flex flex-wrap items-center gap-2 px-5 py-3.5">
          <SearchInput aria-label="Search tasks" placeholder="Search tasks…" value={search} onChange={(e) => resetPage(setSearch)(e.target.value)} className="w-full sm:w-64" />
          <FilterSelect aria-label="Filter by status" value={status} onChange={(e) => resetPage(setStatus)(e.target.value)}>
            <option value="">All statuses</option>
            {TASK_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </FilterSelect>
          <FilterSelect aria-label="Filter by priority" value={priority} onChange={(e) => resetPage(setPriority)(e.target.value)}>
            <option value="">All priorities</option>
            {PRIORITIES.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </FilterSelect>
        </div>
        <QueryState
          query={query}
          isEmpty={(d) => d.items.length === 0}
          empty={
            <EmptyState
              icon={ListChecks}
              title={filtered ? 'No tasks match these filters' : 'No tasks yet'}
              message={filtered ? 'Try clearing a filter.' : canManage ? 'Create a task and assign it to a teammate.' : 'Tasks assigned to you will show up here.'}
              action={!filtered && newButton}
            />
          }
        >
          {({ items, meta }) => (
            <>
              <Table head={['Task', 'Project', 'Assignee', 'Priority', 'Due', 'Status', '']}>
                {items.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <button onClick={() => setEditing(t)} disabled={!canManage} className="block max-w-72 truncate text-left font-medium text-ink enabled:hover:text-primary">
                        {t.name}
                      </button>
                    </td>
                    <td>
                      {t.project ? (
                        <Link to={`/projects/${t.project.id}?tab=board`} className="text-body hover:text-primary">
                          {t.project.name}
                        </Link>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td>
                      {t.assignee ? (
                        <span className="flex items-center gap-2 whitespace-nowrap text-body">
                          <Avatar name={t.assignee.name} src={t.assignee.avatar_url} size="xs" /> {t.assignee.name}
                        </span>
                      ) : (
                        <span className="text-muted">Unassigned</span>
                      )}
                    </td>
                    <td>
                      <Badge>{t.priority}</Badge>
                    </td>
                    <td className="whitespace-nowrap text-body">{t.due_date ? formatDate(t.due_date) : '—'}</td>
                    <td>
                      <select
                        aria-label={`Status of ${t.name}`}
                        value={t.status}
                        onChange={(e) => setTaskStatus.mutate({ id: t.id, status: e.target.value as TaskStatus })}
                        className="h-8 rounded-full border border-line bg-white px-2 text-xs font-medium text-ink outline-none focus:border-primary"
                      >
                        {TASK_STATUSES.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <div className={canManage ? 'flex justify-end gap-1' : 'hidden'}>
                        <Button variant="ghost" size="icon" aria-label={`Edit ${t.name}`} onClick={() => setEditing(t)}>
                          <Pencil className="size-4" />
                        </Button>
                        <Button variant="ghost" size="icon" aria-label={`Delete ${t.name}`} className="hover:text-danger" onClick={() => setToDelete(t)}>
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </Table>
              <Pagination meta={meta} onPage={setPage} />
            </>
          )}
        </QueryState>
      </Card>

      <TaskFormModal open={creating} onClose={() => setCreating(false)} />
      <TaskFormModal open={!!editing} onClose={() => setEditing(null)} task={editing} />
      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && remove.mutate(toDelete.id)}
        loading={remove.isPending}
        title="Delete task?"
        message={`“${toDelete?.name}” will be permanently removed.`}
      />
    </>
  )
}
