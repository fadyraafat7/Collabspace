import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { CheckList, Input, Select, Textarea } from '@/components/ui/Form'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { useMut } from '@/lib/hooks'
import { useProjectOptions, useUserOptions } from '@/lib/options'
import { meetingsApi } from '@/lib/services'
import { toDateInput, toTimeInput } from '@/lib/utils'
import { MEETING_STATUSES, type ID, type Meeting } from '@/types'

interface Props {
  open: boolean
  onClose: () => void
  meeting?: Meeting | null
  projectId?: ID
}

export function MeetingFormModal(props: Props) {
  return (
    <Modal open={props.open} onClose={props.onClose} title={props.meeting ? 'Edit meeting' : 'Schedule meeting'}>
      <MeetingForm key={props.meeting?.id ?? 'new'} {...props} />
    </Modal>
  )
}

function MeetingForm({ onClose, meeting, projectId }: Props) {
  const projects = useProjectOptions(!projectId && !meeting)
  const users = useUserOptions()
  const [form, setForm] = useState({
    title: meeting?.title ?? '',
    description: meeting?.description ?? '',
    meeting_date: toDateInput(meeting?.meeting_date ?? meeting?.date),
    start_time: toTimeInput(meeting?.start_time),
    end_time: toTimeInput(meeting?.end_time),
    meeting_link: meeting?.meeting_link ?? '',
    project_id: String(meeting?.project_id ?? projectId ?? ''),
    status: meeting?.status ?? 'Scheduled',
  })
  const [participants, setParticipants] = useState<ID[]>(() => (meeting?.participants ?? []).map((p) => p.id))
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }))

  const save = useMut(
    () => {
      const { project_id, status, ...rest } = form
      const body = { ...rest, participants }
      return meeting
        ? meetingsApi.update(meeting.id, { ...body, status })
        : meetingsApi.create({ ...body, project_id: Number(project_id) })
    },
    {
      invalidate: [['meetings'], ['meeting'], ['dashboard']],
      success: meeting ? 'Meeting updated' : 'Meeting scheduled',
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
      <Input label="Title" required value={form.title} onChange={set('title')} error={err.title} wrapperClassName="sm:col-span-2" placeholder="e.g. Sprint planning" />
      <Textarea label="Agenda" value={form.description} onChange={set('description')} error={err.description} wrapperClassName="sm:col-span-2" />
      {!projectId && !meeting && (
        <Select label="Project" required value={form.project_id} onChange={set('project_id')} error={err.project_id} wrapperClassName="sm:col-span-2">
          <option value="">{projects.isPending ? 'Loading projects…' : 'Select a project'}</option>
          {projects.data?.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      )}
      <Input label="Date" type="date" required value={form.meeting_date} onChange={set('meeting_date')} error={err.meeting_date} wrapperClassName={meeting ? undefined : 'sm:col-span-2'} />
      {meeting && (
        <Select label="Status" value={form.status} onChange={set('status')} error={err.status}>
          {MEETING_STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
      )}
      <Input label="Starts" type="time" required value={form.start_time} onChange={set('start_time')} error={err.start_time} />
      <Input label="Ends" type="time" required value={form.end_time} onChange={set('end_time')} error={err.end_time} />
      <Input label="Meeting link" type="url" required value={form.meeting_link} onChange={set('meeting_link')} error={err.meeting_link} wrapperClassName="sm:col-span-2" placeholder="https://meet.google.com/…" />
      <div className="sm:col-span-2">
        <CheckList
          label="Participants"
          value={participants}
          onChange={setParticipants}
          options={(users.data ?? []).map((u) => ({ value: u.id, label: u.name, sub: u.job_title ?? undefined }))}
          empty={users.isPending ? 'Loading people…' : 'No people available.'}
        />
        {err.participants && <p className="mt-1.5 text-xs text-danger">{err.participants}</p>}
      </div>
      <div className="sm:col-span-2">
        <ModalActions>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            {meeting ? 'Save changes' : 'Schedule meeting'}
          </Button>
        </ModalActions>
      </div>
    </form>
  )
}
