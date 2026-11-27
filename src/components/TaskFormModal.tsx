import { Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Input, Select, Textarea } from '@/components/ui/Form'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { useMut } from '@/lib/hooks'
import { useProjectOptions, useTeamOptions, useUserOptions } from '@/lib/options'
import { tasksApi } from '@/lib/services'
import { toDateInput } from '@/lib/utils'
import { PRIORITIES, TASK_STATUSES, type ID, type Task, type TaskStatus } from '@/types'

interface Props {
  open: boolean
  onClose: () => void
  task?: Task | null
  /** Pre-selects and locks the project (used inside a project page). */
  projectId?: ID
  defaultStatus?: TaskStatus
}

const toId = (v: string) => (v ? Number(v) : null)

export function TaskFormModal(props: Props) {
  // Remount per task/open so the form state always starts from the right values.
  return <Modal open={props.open} onClose={props.onClose} title={props.task ? 'Edit task' : 'New task'}>
    <TaskForm key={props.task?.id ?? 'new'} {...props} />
  </Modal>
}

function TaskForm({ onClose, task, projectId, defaultStatus }: Props) {
  const projects = useProjectOptions(!projectId)
  const teams = useTeamOptions()
  const users = useUserOptions()
  const [form, setForm] = useState({
    name: task?.name ?? '',
    description: task?.description ?? '',
    project_id: String(task?.project_id ?? projectId ?? ''),
    team_id: String(task?.team_id ?? ''),
    assigned_to: String(task?.assigned_to ?? task?.assignee?.id ?? ''),
    priority: task?.priority ?? 'Medium',
    status: task?.status ?? defaultStatus ?? 'Pending',
    due_date: toDateInput(task?.due_date),
  })
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }))

  const save = useMut(
    async () => {
      const body = {
        ...form,
        project_id: Number(form.project_id),
        team_id: toId(form.team_id),
        assigned_to: toId(form.assigned_to),
        due_date: form.due_date || null,
      }
      if (!task) return tasksApi.create(body)
      // Reassignment has its own endpoint (it notifies the new assignee); everything else is a plain update.
      const { assigned_to, team_id, ...details } = body
      const updated = await tasksApi.update(task.id, details)
      const reassigned = assigned_to !== (task.assigned_to ?? task.assignee?.id ?? null) || team_id !== (task.team_id ?? null)
      return reassigned ? tasksApi.assign(task.id, { assigned_to, team_id }) : updated
    },
    {
      invalidate: [['tasks'], ['kanban'], ['dashboard'], ['project']],
      success: task ? 'Task updated' : 'Task created',
      onSuccess: onClose,
      silent: true,
    },
  )
  const err = save.fieldErrors
  // Deleting asks for a second click instead of stacking a confirm dialog on top of this one.
  const [confirmDelete, setConfirmDelete] = useState(false)
  const remove = useMut(() => tasksApi.remove(task!.id), {
    invalidate: [['tasks'], ['kanban'], ['dashboard'], ['project']],
    success: 'Task deleted',
    onSuccess: onClose,
  })

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    save.mutate()
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
      <Input label="Task name" required value={form.name} onChange={set('name')} error={err.name} wrapperClassName="sm:col-span-2" placeholder="e.g. Design the onboarding flow" />
      <Textarea label="Description" value={form.description} onChange={set('description')} error={err.description} wrapperClassName="sm:col-span-2" />
      {!projectId && (
        <Select label="Project" required value={form.project_id} onChange={set('project_id')} error={err.project_id} wrapperClassName="sm:col-span-2">
          <option value="">{projects.isPending ? 'Loading projects…' : 'Select a project'}</option>
          {projects.data?.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      )}
      <Select label="Status" value={form.status} onChange={set('status')} error={err.status}>
        {TASK_STATUSES.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </Select>
      <Select label="Priority" value={form.priority} onChange={set('priority')} error={err.priority}>
        {PRIORITIES.map((p) => (
          <option key={p}>{p}</option>
        ))}
      </Select>
      <Select label="Assignee" value={form.assigned_to} onChange={set('assigned_to')} error={err.assigned_to}>
        <option value="">Unassigned</option>
        {/* Keep the current assignee selectable even if the user list can't be loaded. */}
        {task?.assignee && !users.data?.some((u) => u.id === task.assignee?.id) && (
          <option value={task.assignee.id}>{task.assignee.name}</option>
        )}
        {users.data?.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name}
          </option>
        ))}
      </Select>
      <Select label="Team" value={form.team_id} onChange={set('team_id')} error={err.team_id}>
        <option value="">No team</option>
        {teams.data?.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </Select>
      <Input label="Due date" type="date" value={form.due_date} onChange={set('due_date')} error={err.due_date} />
      <div className="sm:col-span-2">
        <ModalActions>
          {task && (
            <Button
              variant={confirmDelete ? 'danger' : 'ghost'}
              className={confirmDelete ? 'sm:mr-auto' : 'hover:text-danger sm:mr-auto'}
              loading={remove.isPending}
              onClick={() => (confirmDelete ? remove.mutate() : setConfirmDelete(true))}
              onBlur={() => setConfirmDelete(false)}
            >
              {!remove.isPending && <Trash2 className="size-4" />}
              {confirmDelete ? 'Click again to delete' : 'Delete task'}
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            {task ? 'Save changes' : 'Create task'}
          </Button>
        </ModalActions>
      </div>
    </form>
  )
}
