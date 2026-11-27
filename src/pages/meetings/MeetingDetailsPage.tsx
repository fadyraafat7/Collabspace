import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { CalendarDays, Check, ChevronRight, ClipboardList, Clock, ExternalLink, ListPlus, Pencil, Search, Sparkles, Trash2, Video } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/Modal'
import { Avatar, AvatarStack, Badge, Card, CardHeader, EmptyState, QueryState } from '@/components/ui/Misc'
import { useDocumentTitle, useMut, useNow } from '@/lib/hooks'
import { meetingsApi } from '@/lib/services'
import { useCanManage } from '@/context/AuthContext'
import { cn, formatTime, textOf, timeAgo } from '@/lib/utils'
import { MeetingFormModal } from '@/pages/meetings/MeetingFormModal'
import type { ID, Meeting, MeetingComment } from '@/types'

type Tab = 'summary' | 'notes' | 'comments'
const TABS: { value: Tab; label: string }[] = [
  { value: 'summary', label: 'AI Summary' },
  { value: 'notes', label: 'Note' },
  { value: 'comments', label: 'Comments' },
]

const longDate = (v?: string) => {
  if (!v) return '—'
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T00:00:00` : v)
  return Number.isNaN(d.getTime()) ? v : d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
}

/** When the meeting starts/ends, from its date and HH:MM times (local time). */
function meetingWindow(m: Meeting) {
  const day = (m.meeting_date ?? m.date ?? '').slice(0, 10)
  const at = (t?: string) => (day && t ? new Date(`${day}T${t.slice(0, 5)}:00`) : null)
  return { start: at(m.start_time), end: at(m.end_time) }
}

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
      <QueryState query={query}>
        {(m) => (
          <>
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
              <div className="min-w-0 space-y-5">
                <div>
                  <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-1.5 text-[13px]">
                    <Link to="/meetings" className="text-body hover:text-ink">
                      Meetings
                    </Link>
                    <ChevronRight className="size-3.5 text-body" aria-hidden />
                    <span className="max-w-72 truncate text-ink" aria-current="page">
                      {m.title}
                    </span>
                  </nav>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h1 className="text-[28px] leading-9 font-semibold tracking-tight text-ink">{m.title}</h1>
                    <div className="flex items-center gap-2">
                      <Badge>{m.status}</Badge>
                      {canManage && (
                        <>
                          <Button variant="outline" size="icon" className="size-9" aria-label="Edit meeting" onClick={() => setEditing(true)}>
                            <Pencil className="size-4" />
                          </Button>
                          <Button variant="outline" size="icon" className="size-9 hover:text-danger" aria-label="Delete meeting" onClick={() => setDeleting(true)}>
                            <Trash2 className="size-4" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-ink">
                    {m.project && (
                      <Link to={`/projects/${m.project.id}`} className="inline-flex items-center gap-2 hover:text-primary">
                        <span className="flex size-7 items-center justify-center rounded-full bg-violet-soft text-violet">
                          <ClipboardList className="size-3.5" aria-hidden />
                        </span>
                        {m.project.name}
                      </Link>
                    )}
                    {!!m.participants?.length && <AvatarStack people={m.participants} max={6} />}
                    <span className="inline-flex items-center gap-1.5 text-xs">
                      <CalendarDays className="size-4 text-body" aria-hidden /> {longDate(m.meeting_date ?? m.date)}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-xs">
                      <Clock className="size-4 text-body" aria-hidden /> {formatTime(m.start_time)} - {formatTime(m.end_time)}
                    </span>
                  </div>
                </div>

                <MeetingStage meeting={m} />

                {m.description && <p className="text-sm leading-relaxed whitespace-pre-wrap text-body">{m.description}</p>}

                <div>
                  <div role="tablist" className="mb-2 flex gap-1">
                    {TABS.map((t) => (
                      <button
                        key={t.value}
                        role="tab"
                        aria-selected={tab === t.value}
                        onClick={() => setTab(t.value)}
                        className={cn(
                          'rounded-md px-4 py-1.5 text-[13px] transition-colors',
                          tab === t.value ? 'bg-[#ececee] font-medium text-ink' : 'text-body hover:text-ink',
                        )}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  {tab === 'summary' && <SummaryTab meetingId={id} />}
                  {tab === 'notes' && <NotesTab meetingId={id} />}
                  {tab === 'comments' && <CommentsTab meetingId={id} />}
                </div>
              </div>

              <div className="min-w-0 space-y-5">
                <TranscriptPanel meeting={m} />
                <Participants meeting={m} />
              </div>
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

/**
 * The design shows a recording here, but the API stores no recordings, so this panel
 * shows where the meeting stands and how to join it instead of a fake player.
 */
function MeetingStage({ meeting: m }: { meeting: Meeting }) {
  const { start, end } = meetingWindow(m)
  const now = useNow()
  const live = !!start && !!end && start.getTime() <= now && now <= end.getTime() && m.status !== 'Cancelled'
  const upcoming = !!start && start.getTime() > now && m.status === 'Scheduled'
  const ended = m.status === 'Completed' || (!!end && end.getTime() < now)
  const canJoin = !!m.meeting_link && m.status !== 'Cancelled' && !ended
  const startsIn = start ? Math.round((start.getTime() - now) / 60_000) : 0
  const when =
    startsIn < 60 ? `in ${startsIn} min` : startsIn < 1440 ? `in ${Math.round(startsIn / 60)} h` : `on ${start?.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}`

  return (
    <div className="relative flex aspect-[16/7] min-h-56 flex-col items-center justify-center overflow-hidden rounded-[20px] bg-gradient-to-br from-primary-dark via-[#1d2f6b] to-primary px-6 text-center text-white">
      <div className="pointer-events-none absolute -top-16 -right-16 size-64 rounded-full bg-white/5" aria-hidden />
      <div className="pointer-events-none absolute -bottom-20 -left-10 size-72 rounded-full bg-white/5" aria-hidden />
      <span className={cn('mb-4 flex size-16 items-center justify-center rounded-full', live ? 'bg-danger' : 'bg-white/15')}>
        <Video className="size-7" aria-hidden />
      </span>
      {m.status === 'Cancelled' ? (
        <p className="text-lg font-medium">This meeting was cancelled</p>
      ) : live ? (
        <>
          <p className="text-lg font-medium">Happening now</p>
          <p className="mt-1 text-sm text-white/75">The meeting started at {formatTime(m.start_time)}.</p>
        </>
      ) : upcoming ? (
        <>
          <p className="text-lg font-medium">Starts {when}</p>
          <p className="mt-1 text-sm text-white/75">{m.participants_count ?? m.participants?.length ?? 0} people invited</p>
        </>
      ) : ended ? (
        <>
          <p className="text-lg font-medium">This meeting has ended</p>
          <p className="mt-1 max-w-md text-sm text-white/75">Recordings aren't kept. Read the AI summary below, or paste the transcript on the right to generate one.</p>
        </>
      ) : (
        <p className="text-lg font-medium">Scheduled</p>
      )}
      {canJoin && (
        <a
          href={m.meeting_link}
          target="_blank"
          rel="noreferrer"
          className="mt-5 inline-flex h-11 items-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-primary hover:bg-white/90"
        >
          Join meeting <ExternalLink className="size-4" />
        </a>
      )}
    </div>
  )
}

interface TranscriptLine {
  time?: string
  speaker?: string
  text: string
}

/** Reads lines like "00:40 Ahmed Hassan: text", "[01:23] Omar: text" or plain text. */
function parseTranscript(raw: string): TranscriptLine[] {
  const lines: TranscriptLine[] = []
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue
    const m = /^\s*(?:\[?(\d{1,2}:\d{2}(?::\d{2})?)\]?\s*[-–]?\s*)?(?:([^:\n]{1,40}?):\s+)?(.+)$/.exec(line)
    if (!m) continue
    const [, time, speaker, text] = m
    // A line without a speaker continues the previous one.
    if (!speaker && !time && lines.length) lines[lines.length - 1].text += ` ${text.trim()}`
    else lines.push({ time, speaker: speaker?.trim(), text: text.trim() })
  }
  return lines
}

const transcriptKey = (id: ID) => `collabspace.transcript.${id}`

/**
 * The API takes a transcript only to generate the summary and doesn't keep it,
 * so the pasted text is saved in this browser to read and search later.
 */
function TranscriptPanel({ meeting }: { meeting: Meeting }) {
  const [saved, setSaved] = useState(() => localStorage.getItem(transcriptKey(meeting.id)) ?? '')
  const [draft, setDraft] = useState(saved)
  const [editing, setEditing] = useState(!saved)
  const [q, setQ] = useState('')
  const lines = useMemo(() => parseTranscript(saved), [saved])
  const needle = q.trim().toLowerCase()
  const shown = needle ? lines.filter((l) => `${l.speaker ?? ''} ${l.text}`.toLowerCase().includes(needle)) : lines
  const people = meeting.participants ?? []
  const avatarFor = (speaker?: string) =>
    speaker ? people.find((p) => p.name.toLowerCase() === speaker.toLowerCase() || p.name.toLowerCase().startsWith(speaker.toLowerCase())) : undefined

  const generate = useMut(() => meetingsApi.generateSummary(meeting.id, saved), {
    invalidate: [['meeting', meeting.id, 'summary'], ['meeting', meeting.id]],
    success: 'AI summary generated',
  })
  const save = (e: FormEvent) => {
    e.preventDefault()
    const text = draft.trim()
    if (text) localStorage.setItem(transcriptKey(meeting.id), text)
    else localStorage.removeItem(transcriptKey(meeting.id))
    setSaved(text)
    setEditing(!text)
  }

  return (
    <Card className="flex max-h-[calc(100svh-7rem)] flex-col p-5 lg:sticky lg:top-20">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-xl font-medium text-ink">Meeting Transcript</h2>
        {saved && !editing && (
          <Button variant="outline" size="sm" className="rounded-xl" onClick={() => setEditing(true)}>
            <Pencil className="size-3.5" /> Edit
          </Button>
        )}
      </div>

      {editing ? (
        <form onSubmit={save} className="flex flex-col">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={10}
            aria-label="Transcript"
            placeholder={'Paste the transcript, one line per speaker:\n00:01 Mohanad Wahib: Good morning everyone…\n00:40 Ahmed Hassan: I went through the new design…'}
            className="w-full resize-y rounded-xl border border-line bg-surface px-3.5 py-3 text-[13px] leading-relaxed outline-none placeholder:text-muted focus:border-primary focus:bg-white"
          />
          <p className="mt-2 text-[11px] text-body">Saved in this browser only — the server uses it to write the summary but doesn't store it.</p>
          <div className="mt-3 flex justify-end gap-2">
            {saved && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setDraft(saved)
                  setEditing(false)
                }}
              >
                Cancel
              </Button>
            )}
            <Button type="submit" size="sm" disabled={!draft.trim() && !saved}>
              Save transcript
            </Button>
          </div>
        </form>
      ) : (
        <>
          <div className="relative mb-4">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink" aria-hidden />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search Transcript"
              aria-label="Search transcript"
              className="h-10 w-full rounded-full bg-surface pr-3 pl-10 text-[13px] text-ink outline-none placeholder:text-ink focus:ring-2 focus:ring-primary/15"
            />
          </div>
          <ol className="scrollbar-thin -mr-2 flex-1 space-y-4 overflow-y-auto pr-2">
            {shown.length === 0 && <li className="py-6 text-center text-[13px] text-body">No lines match “{q}”.</li>}
            {shown.map((l, i) => {
              const person = avatarFor(l.speaker)
              return (
                <li key={i}>
                  {(l.time || l.speaker) && (
                    <div className="mb-1.5 flex items-center gap-2.5">
                      {l.time && <span className="rounded-full border border-line px-2.5 py-0.5 text-[11px] text-ink tabular-nums">{l.time}</span>}
                      {l.speaker && (
                        <span className="flex items-center gap-2 text-[11px] text-ink">
                          <Avatar name={person?.name ?? l.speaker} src={person?.avatar_url} size="xs" className="ring-0" />
                          {l.speaker}
                        </span>
                      )}
                    </div>
                  )}
                  <p className="text-[13px] leading-relaxed text-ink">{l.text}</p>
                </li>
              )
            })}
          </ol>
          <Button className="mt-4 w-full rounded-xl" onClick={() => generate.mutate()} loading={generate.isPending}>
            <Sparkles className="size-4" /> Generate AI summary
          </Button>
        </>
      )}
    </Card>
  )
}

function Participants({ meeting }: { meeting: Meeting }) {
  const people = meeting.participants ?? []
  const mark = useMut((v: { user_id: ID; attended: boolean }) => meetingsApi.attendance(meeting.id, [v]), { invalidate: [['meeting', meeting.id]] })
  return (
    <Card>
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
      <h3 className="mb-2 text-lg font-medium text-ink">{title}</h3>
      <ul className="list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-ink marker:text-ink">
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
  const generate = useMut(() => meetingsApi.generateSummary(meetingId), {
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
        <div className="min-h-64 space-y-5 rounded-2xl bg-[#ececee]/60 p-5">
          {s?.summary ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[22px] font-medium text-ink">AI Generate Summary</h2>
                {!!s.action_items?.length && (
                  <Button variant="outline" size="sm" onClick={() => createTasks.mutate()} loading={createTasks.isPending}>
                    <ListPlus className="size-4" /> Create tasks from action items
                  </Button>
                )}
              </div>
              <p className="text-[15px] leading-relaxed whitespace-pre-wrap text-ink">{s.summary}</p>
              <BulletList title="Key Points" items={s.decisions_made} />
              <BulletList title="Action Items" items={s.action_items} />
              <BulletList title="Risks" items={s.risks} />
              <BulletList title="Next Steps" items={s.next_steps} />
            </>
          ) : (
            <EmptyState
              compact
              icon={Sparkles}
              title="No summary yet"
              message="Paste the transcript on the right for the best result, or generate one from the meeting details."
              action={
                <Button size="sm" onClick={() => generate.mutate()} loading={generate.isPending}>
                  <Sparkles className="size-4" /> Generate summary
                </Button>
              }
            />
          )}
        </div>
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
