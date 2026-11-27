import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { ArrowLeft, CalendarDays, Check, Clock, ExternalLink, ListPlus, Pencil, Sparkles, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/Modal'
import { Avatar, Badge, Card, CardHeader, EmptyState, QueryState, Tabs } from '@/components/ui/Misc'
import { useDocumentTitle, useMut } from '@/lib/hooks'
import { meetingsApi } from '@/lib/services'
import { useCanManage } from '@/context/AuthContext'
import { formatDate, formatTime, textOf, timeAgo } from '@/lib/utils'
import { MeetingFormModal } from '@/pages/meetings/MeetingFormModal'
import type { ID, Meeting, MeetingComment } from '@/types'

type Tab = 'summary' | 'notes' | 'comments'

export function MeetingDetailsPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const query = useQuery({ queryKey: ['meeting', id], queryFn: () => meetingsApi.get(id) })
  useDocumentTitle(query.data?.title ?? 'Meeting')
  const [tab, setTab] = useState<Tab>('summary')
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const canManage = useCanManage()
  const remove = useMut(() => meetingsApi.remove(id), {
    invalidate: [['meetings'], ['dashboard']],
    success: 'Meeting deleted',
    onSuccess: () => navigate('/meetings'),
  })

  return (
    <>
      <Link to="/meetings" className="mb-4 inline-flex items-center gap-1.5 text-[13px] text-body hover:text-ink">
        <ArrowLeft className="size-4" /> All meetings
      </Link>
      <QueryState query={query}>
        {(m) => (
          <>
            <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl font-semibold tracking-tight text-ink">{m.title}</h1>
                  <Badge>{m.status}</Badge>
                </div>
                <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-body">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="size-4" /> {formatDate(m.meeting_date)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="size-4" /> {formatTime(m.start_time)} – {formatTime(m.end_time)}
                  </span>
                  {m.project && (
                    <Link to={`/projects/${m.project.id}`} className="text-primary hover:underline">
                      {m.project.name}
                    </Link>
                  )}
                </p>
              </div>
              <div className="flex gap-2">
                {m.meeting_link && (
                  <a href={m.meeting_link} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover">
                    Join <ExternalLink className="size-4" />
                  </a>
                )}
                <Button variant="outline" size="icon" className={canManage ? 'size-10' : 'hidden'} aria-label="Edit meeting" onClick={() => setEditing(true)}>
                  <Pencil className="size-4" />
                </Button>
                <Button variant="outline" size="icon" className={canManage ? 'size-10 hover:text-danger' : 'hidden'} aria-label="Delete meeting" onClick={() => setDeleting(true)}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </div>

            <div className="grid gap-5 lg:grid-cols-3">
              <div className="min-w-0 lg:col-span-2">
                {m.description && (
                  <Card className="mb-5 p-5">
                    <h2 className="mb-1.5 text-[15px] font-semibold">Agenda</h2>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap text-body">{m.description}</p>
                  </Card>
                )}
                <Tabs
                  value={tab}
                  onChange={setTab}
                  tabs={[
                    { value: 'summary', label: 'AI summary' },
                    { value: 'notes', label: 'My notes' },
                    { value: 'comments', label: 'Discussion' },
                  ]}
                />
                {tab === 'summary' && <SummaryTab meetingId={id} />}
                {tab === 'notes' && <NotesTab meetingId={id} />}
                {tab === 'comments' && <CommentsTab meetingId={id} />}
              </div>
              <Participants meeting={m} />
            </div>
            <MeetingFormModal open={editing} onClose={() => setEditing(false)} meeting={m} />
          </>
        )}
      </QueryState>
      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        onConfirm={() => remove.mutate()}
        loading={remove.isPending}
        title="Delete meeting?"
        message="The meeting, its notes, comments and summary will be removed. This can't be undone."
      />
    </>
  )
}

function Participants({ meeting }: { meeting: Meeting }) {
  const people = meeting.participants ?? []
  const mark = useMut(
    (v: { user_id: ID; attended: boolean }) => meetingsApi.attendance(meeting.id, [v]),
    { invalidate: [['meeting', meeting.id]] },
  )
  return (
    <Card className="self-start">
      <CardHeader title={`Participants (${people.length})`} />
      {people.length === 0 ? (
        <EmptyState compact title="No participants" message="Edit the meeting to invite people." />
      ) : (
        <ul className="px-5 pb-4">
          {people.map((p) => {
            const attended = !!(p.attended ?? p.pivot?.attended)
            return (
              <li key={p.id} className="flex items-center gap-3 py-2">
                <Avatar name={p.name} src={p.avatar_url} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{p.name}</p>
                  {p.job_title && <p className="truncate text-xs text-body">{p.job_title}</p>}
                </div>
                <button
                  onClick={() => mark.mutate({ user_id: p.id, attended: !attended })}
                  disabled={mark.isPending}
                  aria-pressed={attended}
                  className={
                    attended
                      ? 'inline-flex h-7 items-center gap-1 rounded-full bg-success-soft px-2.5 text-xs font-medium text-success'
                      : 'inline-flex h-7 items-center rounded-full border border-line px-2.5 text-xs text-body hover:bg-surface'
                  }
                >
                  {attended && <Check className="size-3.5" />}
                  {attended ? 'Attended' : 'Mark attended'}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

function BulletList({ title, items }: { title: string; items?: unknown[] }) {
  const lines = (items ?? []).map(textOf).filter(Boolean)
  if (!lines.length) return null
  return (
    <div>
      <h3 className="mb-1.5 text-[13px] font-semibold text-ink">{title}</h3>
      <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-body marker:text-muted">
        {lines.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    </div>
  )
}

function SummaryTab({ meetingId }: { meetingId: ID }) {
  const key = ['meeting', meetingId, 'summary']
  const query = useQuery({
    queryKey: key,
    // A 404 just means no summary has been generated yet.
    queryFn: () =>
      meetingsApi.summary(meetingId).catch((e) => {
        if (axios.isAxiosError(e) && e.response?.status === 404) return null
        throw e
      }),
    retry: false,
  })
  const [transcript, setTranscript] = useState('')
  const generate = useMut(() => meetingsApi.generateSummary(meetingId, transcript.trim()), {
    invalidate: [key, ['meeting', meetingId]],
    success: 'Summary generated',
  })
  const createTasks = useMut(() => meetingsApi.createTasks(meetingId), {
    invalidate: [['tasks'], ['kanban']],
    success: (d) => `${d?.tasks_count ?? 0} tasks created from action items`,
  })

  return (
    <QueryState query={query}>
      {(s) => (
        <Card className="space-y-5 p-5">
          {s?.summary ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-[15px] font-semibold">
                  <Sparkles className="size-4 text-primary" /> Summary
                  {s.generated_by_ai && <Badge tone="blue">AI generated</Badge>}
                </h2>
                {!!s.action_items?.length && (
                  <Button variant="outline" size="sm" onClick={() => createTasks.mutate()} loading={createTasks.isPending}>
                    <ListPlus className="size-4" /> Create tasks from action items
                  </Button>
                )}
              </div>
              <p className="text-sm leading-relaxed whitespace-pre-wrap text-body">{s.summary}</p>
              <BulletList title="Decisions made" items={s.decisions_made} />
              <BulletList title="Action items" items={s.action_items} />
              <BulletList title="Risks" items={s.risks} />
              <BulletList title="Next steps" items={s.next_steps} />
            </>
          ) : (
            <EmptyState compact icon={Sparkles} title="No summary yet" message="Paste the meeting transcript (optional) and let the AI write up decisions and action items." />
          )}
          <div className="border-t border-line pt-4">
            <label htmlFor="transcript" className="mb-1.5 block text-[13px] font-medium text-ink">
              Transcript <span className="font-normal text-body">(optional)</span>
            </label>
            <textarea
              id="transcript"
              rows={4}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="Paste the meeting transcript or notes here…"
              className="w-full resize-y rounded-[7px] border border-line px-3 py-2.5 text-sm outline-none placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/10"
            />
            <Button className="mt-3" onClick={() => generate.mutate()} loading={generate.isPending}>
              <Sparkles className="size-4" /> {s?.summary ? 'Regenerate summary' : 'Generate summary'}
            </Button>
          </div>
        </Card>
      )}
    </QueryState>
  )
}

function Composer({ placeholder, onSubmit, loading, initial = '', submitLabel = 'Add', onCancel }: {
  placeholder: string
  onSubmit: (text: string, done: () => void) => void
  loading?: boolean
  initial?: string
  submitLabel?: string
  onCancel?: () => void
}) {
  const [text, setText] = useState(initial)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (text.trim()) onSubmit(text.trim(), () => setText(''))
  }
  return (
    <form onSubmit={submit}>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={2}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full resize-y rounded-[7px] border border-line px-3 py-2.5 text-sm outline-none placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/10"
      />
      <div className="mt-2 flex justify-end gap-2">
        {onCancel && (
          <Button variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" size="sm" loading={loading} disabled={!text.trim()}>
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}

function NotesTab({ meetingId }: { meetingId: ID }) {
  const key = ['meeting', meetingId, 'notes']
  const query = useQuery({ queryKey: key, queryFn: () => meetingsApi.notes(meetingId) })
  const [editingId, setEditingId] = useState<ID | null>(null)
  const add = useMut((content: string) => meetingsApi.addNote(meetingId, content), { invalidate: [key] })
  const update = useMut((v: { id: ID; content: string }) => meetingsApi.updateNote(meetingId, v.id, v.content), {
    invalidate: [key],
    onSuccess: () => setEditingId(null),
  })
  const remove = useMut((noteId: ID) => meetingsApi.removeNote(meetingId, noteId), { invalidate: [key] })

  return (
    <Card className="p-5">
      <Composer placeholder="Write a private note…" loading={add.isPending} submitLabel="Add note" onSubmit={(t, done) => add.mutate(t, { onSuccess: done })} />
      <div className="mt-4">
        <QueryState query={query} isEmpty={(d) => d.items.length === 0} empty={<EmptyState compact title="No notes yet" message="Notes are only visible to you." />}>
          {({ items }) => (
            <ul className="space-y-3">
              {items.map((n) => (
                <li key={n.id} className="rounded-xl bg-surface p-3.5">
                  {editingId === n.id ? (
                    <Composer placeholder="Edit note" initial={n.content} submitLabel="Save" loading={update.isPending} onCancel={() => setEditingId(null)} onSubmit={(content) => update.mutate({ id: n.id, content })} />
                  ) : (
                    <>
                      <p className="text-sm leading-relaxed whitespace-pre-wrap text-ink">{n.content}</p>
                      <div className="mt-2 flex items-center gap-3 text-xs text-body">
                        <span>{timeAgo(n.updated_at ?? n.created_at)}</span>
                        <button onClick={() => setEditingId(n.id)} className="font-medium hover:text-primary">
                          Edit
                        </button>
                        <button onClick={() => remove.mutate(n.id)} className="font-medium hover:text-danger">
                          Delete
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </QueryState>
      </div>
    </Card>
  )
}

function CommentsTab({ meetingId }: { meetingId: ID }) {
  const key = ['meeting', meetingId, 'comments']
  const query = useQuery({ queryKey: key, queryFn: () => meetingsApi.comments(meetingId) })
  const [replyTo, setReplyTo] = useState<ID | null>(null)
  const [editingId, setEditingId] = useState<ID | null>(null)
  const add = useMut((v: { body: string; parent?: ID }) => meetingsApi.addComment(meetingId, v.body, v.parent), {
    invalidate: [key],
    onSuccess: () => setReplyTo(null),
  })
  const update = useMut((v: { id: ID; body: string }) => meetingsApi.updateComment(meetingId, v.id, v.body), {
    invalidate: [key],
    onSuccess: () => setEditingId(null),
  })
  const remove = useMut((commentId: ID) => meetingsApi.removeComment(meetingId, commentId), { invalidate: [key] })

  const renderComment = (c: MeetingComment, isReply = false) => (
    <li key={c.id} className="flex gap-3">
      <Avatar name={c.author?.name} src={c.author?.avatar_url} size={isReply ? 'xs' : 'sm'} />
      <div className="min-w-0 flex-1">
        <p className="text-xs text-body">
          <span className="text-[13px] font-semibold text-ink">{c.author?.name}</span> · {timeAgo(c.created_at)}
          {c.is_edited && ' · edited'}
        </p>
        {editingId === c.id ? (
          <div className="mt-1.5">
            <Composer placeholder="Edit comment" initial={c.body} submitLabel="Save" loading={update.isPending} onCancel={() => setEditingId(null)} onSubmit={(body) => update.mutate({ id: c.id, body })} />
          </div>
        ) : (
          <p className="mt-0.5 text-sm leading-relaxed break-words whitespace-pre-wrap text-ink">{c.body}</p>
        )}
        <div className="mt-1 flex gap-3 text-xs font-medium text-body">
          {!isReply && (
            <button onClick={() => setReplyTo(replyTo === c.id ? null : c.id)} className="hover:text-primary">
              Reply
            </button>
          )}
          {c.can_edit && (
            <button onClick={() => setEditingId(c.id)} className="hover:text-primary">
              Edit
            </button>
          )}
          {c.can_delete && (
            <button onClick={() => remove.mutate(c.id)} className="hover:text-danger">
              Delete
            </button>
          )}
        </div>
        {!!c.replies?.length && <ul className="mt-3 space-y-3">{c.replies.map((r) => renderComment(r, true))}</ul>}
        {replyTo === c.id && (
          <div className="mt-3">
            <Composer placeholder={`Reply to ${c.author?.name ?? 'comment'}…`} submitLabel="Reply" loading={add.isPending} onCancel={() => setReplyTo(null)} onSubmit={(body) => add.mutate({ body, parent: c.id })} />
          </div>
        )}
      </div>
    </li>
  )

  return (
    <Card className="p-5">
      <Composer placeholder="Add to the discussion…" submitLabel="Comment" loading={add.isPending && replyTo === null} onSubmit={(body, done) => add.mutate({ body }, { onSuccess: done })} />
      <div className="mt-5">
        <QueryState query={query} isEmpty={(d) => d.items.length === 0} empty={<EmptyState compact title="No comments yet" message="Be the first to share a thought." />}>
          {({ items }) => <ul className="space-y-5">{items.map((c) => renderComment(c))}</ul>}
        </QueryState>
      </div>
    </Card>
  )
}
