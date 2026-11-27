import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { CheckList, Input, Select, Textarea } from '@/components/ui/Form'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { useMut } from '@/lib/hooks'
import { useTeamOptions } from '@/lib/options'
import { projectsApi } from '@/lib/services'
import { toDateInput } from '@/lib/utils'
import { PRIORITIES, PROJECT_STATUSES, type ID, type Project } from '@/types'

interface Props {
  open: boolean
  onClose: () => void
  project?: Project | null
}

export function ProjectFormModal(props: Props) {
  return (
    <Modal open={props.open} onClose={props.onClose} title={props.project ? 'Edit project' : 'New project'}>
      <ProjectForm key={props.project?.id ?? 'new'} {...props} />
    </Modal>
  )
}

function ProjectForm({ onClose, project }: Props) {
  const teams = useTeamOptions(!project)
  const [form, setForm] = useState({
    name: project?.name ?? '',
    description: project?.description ?? '',
    start_date: toDateInput(project?.start_date),
    deadline: toDateInput(project?.deadline),
    priority: project?.priority ?? 'Medium',
    status: project?.status ?? 'Pending',
  })
  const [teamIds, setTeamIds] = useState<ID[]>([])
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }))

  const save = useMut(
    () => (project ? projectsApi.update(project.id, form) : projectsApi.create({ ...form, teams: teamIds })),
    {
      invalidate: [['projects'], ['project'], ['dashboard'], ['options', 'projects']],
      success: project ? 'Project updated' : 'Project created',
      onSuccess: onClose,
      silent: true,
    },
  )
  const err = save.fieldErrors

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    save.mutate()
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
      <Input label="Project name" required value={form.name} onChange={set('name')} error={err.name} wrapperClassName="sm:col-span-2" placeholder="e.g. Website redesign" />
      <Textarea label="Description" value={form.description} onChange={set('description')} error={err.description} wrapperClassName="sm:col-span-2" />
      <Input label="Start date" type="date" required value={form.start_date} onChange={set('start_date')} error={err.start_date} />
      <Input label="Deadline" type="date" required min={form.start_date || undefined} value={form.deadline} onChange={set('deadline')} error={err.deadline} />
      <Select label="Priority" value={form.priority} onChange={set('priority')} error={err.priority}>
        {PRIORITIES.map((p) => (
          <option key={p}>{p}</option>
        ))}
      </Select>
      <Select label="Status" value={form.status} onChange={set('status')} error={err.status}>
        {PROJECT_STATUSES.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </Select>
      {!project && (
        <div className="sm:col-span-2">
          <CheckList
            label="Teams"
            value={teamIds}
            onChange={setTeamIds}
            options={(teams.data ?? []).map((t) => ({ value: t.id, label: t.name }))}
            empty={teams.isPending ? 'Loading teams…' : 'No teams yet — you can assign them later.'}
          />
        </div>
      )}
      <div className="sm:col-span-2">
        <ModalActions>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            {project ? 'Save changes' : 'Create project'}
          </Button>
        </ModalActions>
      </div>
    </form>
  )
}
