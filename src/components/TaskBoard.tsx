import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, Check, EllipsisVertical, Paperclip, Plus } from 'lucide-react'
import { useEffect, useRef, useState, type DragEvent } from 'react'
import { toast } from 'sonner'
import { TaskFormModal } from '@/components/TaskFormModal'
import { Avatar, QueryState } from '@/components/ui/Misc'
import { getErrorMessage } from '@/lib/api'
import { projectsApi, tasksApi } from '@/lib/services'
import { useCanManage } from '@/context/AuthContext'
import { cn, normalizeKanban, num, type Board } from '@/lib/utils'
import { PRIORITIES, TASK_STATUSES, type ID, type Task, type TaskStatus } from '@/types'

const COLUMNS: Record<TaskStatus, { label: string; header: string }> = {
  Pending: { label: 'To-do', header: 'bg-surface' },
  'In Progress': { label: 'In Progress', header: 'bg-primary-soft' },
  'In Review': { label: 'In Review', header: 'bg-[#fcebf4]' },
  Completed: { label: 'Completed Tasks', header: 'bg-success-soft' },
}

const priorityPill: Record<string, string> = {
  Critical: 'bg-danger-soft font-semibold text-danger',
  High: 'bg-danger-soft text-danger',
  Medium: 'bg-warning-soft text-warning',
  Low: 'bg-success-soft text-success',
}

type SortBy = 'default' | 'priority' | 'due'
const SORTS: { value: SortBy; label: string }[] = [
  { value: 'default', label: 'Default' },
  { value: 'priority', label: 'Priority' },
  { value: 'due', label: 'Due date' },
]

function sortTasks(tasks: Task[], by: SortBy): Task[] {
  if (by === 'priority') {
    const rank = (t: Task) => PRIORITIES.indexOf(t.priority ?? 'Low')
    return tasks.toSorted((a, b) => rank(b) - rank(a))
  }
  if (by === 'due') {
    // Tasks without a due date go last.
    const time = (t: Task) => (t.due_date ? new Date(t.due_date).getTime() : Number.POSITIVE_INFINITY)
    return tasks.toSorted((a, b) => time(a) - time(b))
  }
  return tasks
}

const shortDate = (value: string) => {
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value)
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/** Column "⋮" menu: add a task and choose how the column is sorted. */
function ColumnMenu({ status, sortBy, onSort, onAdd }: { status: TaskStatus; sortBy: SortBy; onSort: (s: SortBy) => void; onAdd?: () => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  const item = 'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] text-ink hover:bg-surface'
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label={`${COLUMNS[status].label} options`}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex size-7 items-center justify-center rounded-md text-ink hover:bg-white/70"
      >
        <EllipsisVertical className="size-4" />
      </button>
      {open && (
        <div role="menu" className="animate-pop-in absolute right-0 z-20 mt-1 w-44 rounded-xl border border-line bg-white p-1.5 shadow-pop">
          {onAdd && (
            <button
              role="menuitem"
              className={item}
              onClick={() => {
                setOpen(false)
                onAdd()
              }}
            >
              <Plus className="size-4 text-body" /> Add task
            </button>
          )}
          <p className="px-3 pt-2 pb-1 text-[11px] font-medium text-body">Sort by</p>
          {SORTS.map((s) => (
            <button
              key={s.value}
              role="menuitemradio"
              aria-checked={sortBy === s.value}
              className={item}
              onClick={() => {
                onSort(s.value)
                setOpen(false)
              }}
            >
              <Check className={cn('size-4', sortBy === s.value ? 'text-primary' : 'invisible')} />
              {s.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function TaskCard({ task, status, canManage, onOpen, onMove }: { task: Task; status: TaskStatus; canManage: boolean; onOpen: () => void; onMove: (to: TaskStatus) => void }) {
  const attachments = num(task.attachments_count)
  return (
    <article
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/task-id', String(task.id))
        e.dataTransfer.effectAllowed = 'move'
      }}
      className="cursor-grab rounded-xl bg-surface p-3.5 transition-shadow hover:shadow-card active:cursor-grabbing"
    >
      <div className="flex items-start justify-between gap-2">
        <button onClick={onOpen} disabled={!canManage} className="min-w-0 text-left">
          <span className="line-clamp-2 text-[13px] font-semibold text-ink enabled:hover:text-primary">{task.name}</span>
        </button>
        {task.priority && (
          <span className={cn('shrink-0 rounded-md px-1.5 py-0.5 text-[11px] leading-4', priorityPill[task.priority] ?? 'bg-white text-body')}>
            {task.priority}
          </span>
        )}
      </div>
      <p className="mt-2 line-clamp-2 min-h-8 text-xs leading-4 text-body">{task.description || 'No description.'}</p>

      <div className="mt-4 flex items-center gap-3 text-xs text-ink">
        {task.assignee ? (
          <span className="flex min-w-0 items-center gap-1.5" title={`Assigned to ${task.assignee.name}`}>
            <Avatar name={task.assignee.name} src={task.assignee.avatar_url} size="xs" />
            <span className="truncate text-[11px] text-body">{task.assignee.name.split(' ')[0]}</span>
          </span>
        ) : (
          <span className="text-[11px] text-muted">Unassigned</span>
        )}
        <span className="ml-auto flex shrink-0 items-center gap-3">
          {attachments > 0 && (
            <span className="inline-flex items-center gap-1" title={`${attachments} attachment${attachments === 1 ? '' : 's'}`}>
              {attachments}
              <Paperclip className="size-3.5 text-body" aria-hidden />
            </span>
          )}
          {task.due_date && (
            <span className="inline-flex items-center gap-1" title="Due date">
              {shortDate(task.due_date)}
              <CalendarDays className="size-3.5 text-body" aria-hidden />
            </span>
          )}
        </span>
      </div>

      {/* Keyboard/touch alternative to dragging. */}
      <select
        aria-label={`Move “${task.name}” to another column`}
        value={status}
        onChange={(e) => onMove(e.target.value as TaskStatus)}
        className="mt-3 h-7 w-full rounded-md border border-line bg-white px-1.5 text-[11px] text-body outline-none focus:border-primary lg:sr-only"
      >
        {TASK_STATUSES.map((s) => (
          <option key={s} value={s}>
            {COLUMNS[s].label}
          </option>
        ))}
      </select>
    </article>
  )
}

interface TaskBoardProps {
  projectId: ID
  /** Only show tasks whose name or description contains this text. */
  search?: string
  /** Only show tasks assigned to this user. */
  assigneeId?: ID | null
}

/** Kanban board for one project. Drag a card (or use its move menu) to change its status. */
export function TaskBoard({ projectId, search = '', assigneeId = null }: TaskBoardProps) {
  const queryClient = useQueryClient()
  const key = ['kanban', projectId]
  const query = useQuery({ queryKey: key, queryFn: () => projectsApi.kanban(projectId).then(normalizeKanban) })
  const [dragOver, setDragOver] = useState<TaskStatus | null>(null)
  const [editing, setEditing] = useState<Task | null>(null)
  const [creating, setCreating] = useState<TaskStatus | null>(null)
  const [sortBy, setSortBy] = useState<Partial<Record<TaskStatus, SortBy>>>({})
  const canManage = useCanManage()
  const q = search.trim().toLowerCase()
  const filtering = !!q || assigneeId != null
  const visible = (t: Task) =>
    (!q || t.name.toLowerCase().includes(q) || (t.description ?? '').toLowerCase().includes(q)) &&
    (assigneeId == null || (t.assignee?.id ?? t.assigned_to) === assigneeId)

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
          <div className="scrollbar-thin -mx-4 flex items-start gap-5 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0">
            {TASK_STATUSES.map((status) => {
              const col = COLUMNS[status]
              const tasks = sortTasks(board[status].filter(visible), sortBy[status] ?? 'default')
              return (
                <section
                  key={status}
                  aria-label={`${col.label} (${tasks.length})`}
                  onDragOver={(e) => {
                    e.preventDefault()
                    setDragOver(status)
                  }}
                  onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDragOver(null)}
                  onDrop={(e) => onDrop(e, status)}
                  className={cn(
                    'flex w-72 shrink-0 flex-col overflow-hidden rounded-[14px] border bg-white transition-colors lg:w-auto lg:flex-1 lg:basis-0',
                    dragOver === status ? 'border-primary ring-2 ring-primary/15' : 'border-line',
                  )}
                >
                  <header className={cn('flex items-center gap-2 py-3 pr-2.5 pl-4', col.header)}>
                    <span className="size-1.5 rounded-full bg-violet" aria-hidden />
                    <h3 className="text-xs font-semibold text-ink">{col.label}</h3>
                    <span className="text-[11px] text-body tabular-nums">{tasks.length}</span>
                    <span className="ml-auto">
                      <ColumnMenu
                        status={status}
                        sortBy={sortBy[status] ?? 'default'}
                        onSort={(s) => setSortBy((prev) => ({ ...prev, [status]: s }))}
                        onAdd={canManage ? () => setCreating(status) : undefined}
                      />
                    </span>
                  </header>

                  <div className="flex min-h-40 flex-col gap-3 p-4">
                    {canManage && (
                      <button
                        onClick={() => setCreating(status)}
                        className="flex h-9 items-center justify-center gap-2 rounded-full border border-dashed border-primary text-[13px] font-medium text-primary transition-colors hover:bg-primary-soft"
                      >
                        Add Task <Plus className="size-4" />
                      </button>
                    )}
                    {tasks.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        status={status}
                        canManage={canManage}
                        onOpen={() => setEditing(task)}
                        onMove={(to) => void move(task.id, to)}
                      />
                    ))}
                    {tasks.length === 0 && (
                      <p className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-xs text-muted">
                        {filtering ? 'No matching tasks' : 'Drop a task here'}
                      </p>
                    )}
                  </div>
                </section>
              )
            })}
          </div>
        )}
      </QueryState>
      <TaskFormModal open={!!editing} onClose={() => setEditing(null)} task={editing} projectId={projectId} />
      <TaskFormModal open={!!creating} onClose={() => setCreating(null)} projectId={projectId} defaultStatus={creating ?? undefined} />
    </>
  )
}
