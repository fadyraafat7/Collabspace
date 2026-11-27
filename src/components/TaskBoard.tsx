import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, Paperclip, Plus } from 'lucide-react'
import { useState, type DragEvent } from 'react'
import { toast } from 'sonner'
import { TaskFormModal } from '@/components/TaskFormModal'
import { Avatar, Badge, QueryState } from '@/components/ui/Misc'
import { getErrorMessage } from '@/lib/api'
import { projectsApi, tasksApi } from '@/lib/services'
import { useCanManage } from '@/context/AuthContext'
import { cn, formatDate, normalizeKanban, num, type Board } from '@/lib/utils'
import { TASK_STATUSES, type ID, type Task, type TaskStatus } from '@/types'

const dot: Record<TaskStatus, string> = {
  Pending: 'bg-muted',
  'In Progress': 'bg-primary',
  'In Review': 'bg-violet',
  Completed: 'bg-success',
}

/** Kanban board for one project. Drag a card (or use its status menu) to move it. */
export function TaskBoard({ projectId }: { projectId: ID }) {
  const queryClient = useQueryClient()
  const key = ['kanban', projectId]
  const query = useQuery({ queryKey: key, queryFn: () => projectsApi.kanban(projectId).then(normalizeKanban) })
  const [dragOver, setDragOver] = useState<TaskStatus | null>(null)
  const [editing, setEditing] = useState<Task | null>(null)
  const [creating, setCreating] = useState<TaskStatus | null>(null)
  const canManage = useCanManage()

  const move = async (taskId: ID, to: TaskStatus) => {
    const before = queryClient.getQueryData<Board>(key)
    if (!before) return
    const from = TASK_STATUSES.find((s) => before[s].some((t) => t.id === taskId))
    if (!from || from === to) return
    const task = before[from].find((t) => t.id === taskId)!
    // Optimistic move; rolled back if the server rejects it.
    queryClient.setQueryData<Board>(key, {
      ...before,
      [from]: before[from].filter((t) => t.id !== taskId),
      [to]: [{ ...task, status: to }, ...before[to]],
    })
    try {
      await tasksApi.setStatus(taskId, to)
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
      queryClient.invalidateQueries({ queryKey: ['project', projectId] })
    } catch (error) {
      queryClient.setQueryData(key, before)
      toast.error(getErrorMessage(error, "Couldn't move the task."))
    }
  }

  const onDrop = (e: DragEvent, status: TaskStatus) => {
    e.preventDefault()
    setDragOver(null)
    const id = Number(e.dataTransfer.getData('text/task-id'))
    if (id) void move(id, status)
  }

  return (
    <>
      <QueryState query={query}>
        {(board) => (
          <div className="scrollbar-thin -mx-4 flex gap-4 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0">
            {TASK_STATUSES.map((status) => (
              <section
                key={status}
                aria-label={`${status} tasks`}
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragOver(status)
                }}
                onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDragOver(null)}
                onDrop={(e) => onDrop(e, status)}
                className={cn(
                  'flex w-72 shrink-0 flex-col rounded-[14px] border bg-white/70 p-2.5 transition-colors lg:w-auto lg:flex-1 lg:basis-0',
                  dragOver === status ? 'border-primary bg-primary-soft/50' : 'border-line',
                )}
              >
                <header className="flex items-center gap-2 px-1.5 pt-1 pb-2.5">
                  <span className={cn('size-2 rounded-full', dot[status])} aria-hidden />
                  <h3 className="text-[13px] font-semibold text-ink">{status}</h3>
                  <span className="text-xs text-body">{board[status].length}</span>
                  <button
                    onClick={() => setCreating(status)}
                    aria-label={`Add task to ${status}`}
                    className={cn('ml-auto size-6 items-center justify-center rounded-md text-body hover:bg-surface hover:text-primary', canManage ? 'flex' : 'hidden')}
                  >
                    <Plus className="size-4" />
                  </button>
                </header>
                <div className="flex min-h-24 flex-col gap-2">
                  {board[status].map((task) => (
                    <article
                      key={task.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/task-id', String(task.id))
                        e.dataTransfer.effectAllowed = 'move'
                      }}
                      className="cursor-grab rounded-xl border border-line bg-white p-3 shadow-card active:cursor-grabbing"
                    >
                      <button onClick={() => setEditing(task)} disabled={!canManage} className="block w-full text-left">
                        <span className="line-clamp-2 text-sm font-medium text-ink hover:text-primary">{task.name}</span>
                      </button>
                      {task.description && <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-body">{task.description}</p>}
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[11px] text-body">
                        <Badge>{task.priority}</Badge>
                        {task.due_date && (
                          <span className="inline-flex items-center gap-1">
                            <CalendarDays className="size-3" aria-hidden />
                            {formatDate(task.due_date)}
                          </span>
                        )}
                        {num(task.attachments_count) > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Paperclip className="size-3" aria-hidden />
                            {num(task.attachments_count)}
                          </span>
                        )}
                        {task.assignee && <Avatar name={task.assignee.name} src={task.assignee.avatar_url} size="xs" className="ml-auto" />}
                      </div>
                      {/* Keyboard/touch alternative to dragging. */}
                      <select
                        aria-label={`Move “${task.name}” to another column`}
                        value={status}
                        onChange={(e) => void move(task.id, e.target.value as TaskStatus)}
                        className="mt-2.5 h-7 w-full rounded-md border border-line bg-surface px-1.5 text-[11px] text-body outline-none focus:border-primary lg:sr-only"
                      >
                        {TASK_STATUSES.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </article>
                  ))}
                  {board[status].length === 0 && (
                    <p className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-xs text-muted">
                      Drop a task here
                    </p>
                  )}
                </div>
              </section>
            ))}
          </div>
        )}
      </QueryState>
      <TaskFormModal open={!!editing} onClose={() => setEditing(null)} task={editing} projectId={projectId} />
      <TaskFormModal
        open={!!creating}
        onClose={() => setCreating(null)}
        projectId={projectId}
        defaultStatus={creating ?? undefined}
      />
    </>
  )
}
