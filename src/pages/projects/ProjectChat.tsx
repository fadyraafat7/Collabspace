import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  EllipsisVertical,
  FolderOpen,
  Hash,
  MessageSquare,
  MessagesSquare,
  Paperclip,
  Pencil,
  Search,
  Send,
  Trash2,
  X,
  CheckCheck,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Avatar, AvatarStack, EmptyState, QueryState } from '@/components/ui/Misc'
import { useAuth } from '@/context/AuthContext'
import { getErrorMessage } from '@/lib/api'
import { useMut } from '@/lib/hooks'
import { filesApi, messagesApi, projectsApi } from '@/lib/services'
import { cn, formatDate } from '@/lib/utils'
import type { ChatOverview } from '@/pages/ChatsPage'
import type { ID, Message } from '@/types'

const time = (v?: string | null) => (v ? new Date(v).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase() : '')

/** "Today at 5:22 pm" / "Nov 12 at 9:03 am", shown between days. */
function dayLabel(v?: string | null) {
  if (!v) return ''
  const d = new Date(v)
  const today = new Date()
  const yesterday = new Date(today.getTime() - 86_400_000)
  const day = d.toDateString() === today.toDateString() ? 'Today' : d.toDateString() === yesterday.toDateString() ? 'Yesterday' : formatDate(v)
  return `${day} at ${time(v)}`
}

const excerpt = (text: string, max = 40) => (text.length > max ? `${text.slice(0, max).trimEnd()}…` : text)

/** Closes a popover on outside click or Escape. */
function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && close()
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && close()
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, close])
  return ref
}

function IconButton({ label, onClick, children, className }: { label: string; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className={cn('flex size-9 items-center justify-center rounded-full text-ink hover:bg-surface', className)}>
      {children}
    </button>
  )
}

interface ComposerProps {
  /** Resolves once sent; the box is cleared only then, so a failed send keeps the text. */
  onSend: (text: string, file: File | null) => Promise<unknown>
  sending: boolean
  editing: Message | null
  onCancelEdit: () => void
  placeholder?: string
  autoFocus?: boolean
}

/** Message box with an attachment picker and a send button. Enter sends, Shift+Enter adds a line. */
function Composer({ onSend, sending, editing, onCancelEdit, placeholder = 'Write a message', autoFocus }: ComposerProps) {
  // The parent remounts this per edited message (see `key`), so the box starts from its text.
  const [text, setText] = useState(editing?.message ?? '')
  const [file, setFile] = useState<File | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const canSend = !sending && (!!text.trim() || (!!file && !editing))
  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    if (!canSend) return
    onSend(text.trim(), file)
      .then(() => {
        setText('')
        setFile(null)
      })
      // The error is already shown as a toast.
      .catch(() => {})
  }
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      submit()
    }
    if (e.key === 'Escape' && editing) {
      setText('')
      onCancelEdit()
    }
  }

  return (
    <form onSubmit={submit} className="shrink-0">
      {(editing || file) && (
        <div className="mb-2 flex items-center gap-2 rounded-lg bg-white px-3 py-1.5 text-xs text-body shadow-card">
          {editing ? <Pencil className="size-3.5 shrink-0" /> : <Paperclip className="size-3.5 shrink-0" />}
          <span className="min-w-0 flex-1 truncate">{editing ? 'Editing your message' : file?.name}</span>
          <button
            type="button"
            aria-label={editing ? 'Cancel editing' : 'Remove attachment'}
            onClick={() => {
              if (editing) {
                setText('')
                onCancelEdit()
              } else setFile(null)
            }}
            className="text-body hover:text-ink"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}
      <div className="flex items-end gap-3">
        <div className="flex min-h-12 flex-1 items-end rounded-xl bg-white shadow-card focus-within:ring-2 focus-within:ring-primary/20">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            rows={1}
            autoFocus={autoFocus || !!editing}
            placeholder={placeholder}
            aria-label="Message"
            className="max-h-32 min-h-12 flex-1 resize-none bg-transparent px-4 py-3.5 text-sm leading-5 text-ink outline-none placeholder:text-body"
          />
          {!editing && (
            <>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                aria-label="Attach a file"
                title="Attach a file"
                className="m-1.5 flex size-9 shrink-0 items-center justify-center rounded-lg text-ink hover:bg-surface"
              >
                <Paperclip className="size-[18px]" />
              </button>
              <input ref={fileRef} type="file" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </>
          )}
        </div>
        <button
          type="submit"
          disabled={!canSend}
          aria-label={editing ? 'Save message' : 'Send message'}
          className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary text-white transition-colors hover:bg-primary-hover disabled:opacity-50"
        >
          {sending ? <span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <Send className="size-5" />}
        </button>
      </div>
    </form>
  )
}

interface BubbleProps {
  message: Message
  mine: boolean
  replies?: number
  onThread?: () => void
  onEdit?: () => void
  onDelete?: () => void
  highlight?: string
}

function Highlight({ text, query }: { text: string; query?: string }) {
  if (!query) return <>{text}</>
  const parts = text.split(new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'ig'))
  return (
    <>
      {parts.map((p, i) =>
        p.toLowerCase() === query.toLowerCase() ? (
          <mark key={i} className="rounded bg-warning-soft px-0.5 text-inherit">
            {p}
          </mark>
        ) : (
          p
        ),
      )}
    </>
  )
}

function Bubble({ message: m, mine, replies = 0, onThread, onEdit, onDelete, highlight }: BubbleProps) {
  const [downloading, setDownloading] = useState(false)
  // Attachment links point at the API and need the bearer token, so download through the client.
  const download = async () => {
    if (!m.attachment) return
    setDownloading(true)
    try {
      await filesApi.download({ id: m.attachment.id, name: m.attachment.name })
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't download the file."))
    } finally {
      setDownloading(false)
    }
  }
  return (
    <div className={cn('group flex gap-3', mine && 'flex-row-reverse')}>
      {!mine && <Avatar name={m.sender?.name} src={m.sender?.avatar_url} size="md" className="ring-0" />}
      <div className={cn('flex max-w-[75%] min-w-0 flex-col', mine ? 'items-end' : 'items-start')}>
        <div
          className={cn(
            'rounded-xl px-3.5 py-2.5 text-sm leading-relaxed break-words whitespace-pre-wrap',
            mine ? 'bg-primary text-white' : 'bg-white text-ink shadow-card',
          )}
        >
          {!mine && <p className="mb-0.5 text-[11px] font-medium text-ink">{m.sender?.name}</p>}
          <Highlight text={m.message} query={highlight} />
          {m.attachment && (
            <button
              type="button"
              onClick={download}
              disabled={downloading}
              className={cn('mt-1.5 flex max-w-full items-center gap-1.5 text-left text-xs underline', mine ? 'text-white/90' : 'text-primary')}
            >
              <Paperclip className="size-3 shrink-0" /> <span className="truncate">{downloading ? 'Downloading…' : m.attachment.name}</span>
            </button>
          )}
        </div>
        <div className={cn('mt-1 flex items-center gap-2', mine && 'flex-row-reverse')}>
          {replies > 0 && onThread && (
            <button onClick={onThread} className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1 text-[11px] font-medium text-white hover:bg-primary-hover">
              <Hash className="size-3" /> {replies} {replies === 1 ? 'reply' : 'replies'}
            </button>
          )}
          <span className="text-[10px] text-body">
            {time(m.created_at)}
            {m.is_edited && ' · edited'}
          </span>
          <span className="flex gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
            {onThread && replies === 0 && (
              <MiniAction label="Reply in thread" onClick={onThread}>
                <MessageSquare className="size-3.5" />
              </MiniAction>
            )}
            {onEdit && (
              <MiniAction label="Edit" onClick={onEdit}>
                <Pencil className="size-3.5" />
              </MiniAction>
            )}
            {onDelete && (
              <MiniAction label="Delete" onClick={onDelete}>
                <Trash2 className="size-3.5" />
              </MiniAction>
            )}
          </span>
        </div>
      </div>
    </div>
  )
}

function MiniAction({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="flex size-6 items-center justify-center rounded-md text-body hover:bg-white hover:text-ink">
      {children}
    </button>
  )
}

/** Shared send logic: optional file upload, then post (or edit) the message. */
function useSend(projectId: ID, parentId: ID | null, editing: Message | null, onDone: () => void) {
  return useMut(
    async ({ text, file }: { text: string; file: File | null }) => {
      if (editing) return messagesApi.update(editing.id, text)
      const attachment = file ? await filesApi.upload(file, { project_id: projectId }) : null
      return projectsApi.sendMessage(projectId, {
        message: text || attachment?.name || file?.name || '',
        parent_id: parentId,
        file_attachment_id: attachment?.id ?? null,
      })
    },
    { invalidate: [['messages', projectId], ['files']], onSuccess: onDone },
  )
}

function ThreadModal({ projectId, root, replies, onClose }: { projectId: ID; root: Message; replies: Message[]; onClose: () => void }) {
  const { user } = useAuth()
  const [editing, setEditing] = useState<Message | null>(null)
  const [searching, setSearching] = useState(false)
  const [q, setQ] = useState('')
  const send = useSend(projectId, root.id, editing, () => setEditing(null))
  const remove = useMut((id: ID) => messagesApi.remove(id), { invalidate: [['messages', projectId]] })
  const bottomRef = useRef<HTMLDivElement>(null)
  const query = q.trim().toLowerCase()
  const shown = query ? replies.filter((m) => m.message.toLowerCase().includes(query)) : replies

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [replies.length])
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && !editing && onClose()
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [onClose, editing])

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <div className="animate-fade-in absolute inset-0 bg-primary-dark/45" onClick={onClose} aria-hidden />
      <section role="dialog" aria-modal="true" aria-label="Thread" className="animate-pop-in relative flex h-[min(720px,90svh)] w-full max-w-2xl flex-col rounded-2xl bg-surface p-2.5 shadow-pop">
        <header className="flex items-center gap-3 rounded-xl bg-primary px-4 py-3 text-white">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[15px] font-medium">#{excerpt(root.message)}</h2>
            <p className="mt-1 flex items-center gap-1.5 text-[11px] text-white/85">
              <Avatar name={root.sender?.name} src={root.sender?.avatar_url} size="xs" className="size-4 text-[7px] ring-0" />
              {root.sender?.name} · {dayLabel(root.created_at)}
            </p>
          </div>
          <IconButton
            label={searching ? 'Close search' : 'Search thread'}
            onClick={() => {
              setSearching((v) => !v)
              setQ('')
            }}
            className="text-white hover:bg-white/15"
          >
            <Search className="size-[18px]" />
          </IconButton>
          <IconButton label="Close thread" onClick={onClose} className="text-white hover:bg-white/15">
            <X className="size-[18px]" />
          </IconButton>
        </header>
        {searching && (
          <input
            type="search"
            autoFocus
            aria-label="Search thread"
            placeholder="Search replies…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="mt-2 h-9 rounded-lg border border-line bg-white px-3 text-[13px] outline-none focus:border-primary"
          />
        )}

        <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-2 py-4">
          <Bubble message={root} mine={root.sender?.id === user?.id} />
          <div className="flex items-center gap-3 text-[11px] text-body">
            <span className="h-px flex-1 bg-line" />
            {replies.length ? `${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}` : 'No replies yet'}
            <span className="h-px flex-1 bg-line" />
          </div>
          {shown.map((m) => {
            const mine = m.sender?.id === user?.id
            return (
              <Bubble
                key={m.id}
                message={m}
                mine={mine}
                highlight={query}
                onEdit={mine ? () => setEditing(m) : undefined}
                onDelete={mine ? () => remove.mutate(m.id) : undefined}
              />
            )
          })}
          {query && shown.length === 0 && <p className="text-center text-xs text-body">No replies match “{q}”.</p>}
          <div ref={bottomRef} />
        </div>

        <div className="px-1 pb-1">
          <Composer
            key={editing?.id ?? 'new'}
            autoFocus
            placeholder="Reply in thread"
            onSend={(text, file) => send.mutateAsync({ text, file })}
            sending={send.isPending}
            editing={editing}
            onCancelEdit={() => setEditing(null)}
          />
        </div>
      </section>
    </div>,
    document.body,
  )
}

/** A project's channel: header with members, messages, threads and attachments. Polls for new messages. */
export function ProjectChat({ projectId, title }: { projectId: ID; title?: string }) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const key = ['messages', projectId]
  const query = useQuery({
    queryKey: key,
    queryFn: () => projectsApi.messages(projectId, { per_page: 100 }),
    refetchInterval: 8000,
  })
  const project = useQuery({ queryKey: ['project', projectId], queryFn: () => projectsApi.get(projectId), staleTime: 60_000 })
  const [editing, setEditing] = useState<Message | null>(null)
  const [threadId, setThreadId] = useState<ID | null>(null)
  const [searching, setSearching] = useState(false)
  const [q, setQ] = useState('')
  const [menu, setMenu] = useState(false)
  const menuRef = useDismiss(menu, () => setMenu(false))
  const bottomRef = useRef<HTMLDivElement>(null)

  // The API returns newest first; render oldest → newest. Replies live in their thread.
  const { roots, replies } = useMemo(() => {
    const all = [...(query.data?.items ?? [])].sort((a, b) => a.id - b.id)
    const byParent = new Map<ID, Message[]>()
    for (const m of all) if (m.parent) byParent.set(m.parent.id, [...(byParent.get(m.parent.id) ?? []), m])
    // A reply whose parent isn't loaded (older than this page) still shows in the main feed.
    const loaded = new Set(all.map((m) => m.id))
    return { roots: all.filter((m) => !m.parent || !loaded.has(m.parent.id)), replies: byParent }
  }, [query.data])
  const all = query.data?.items ?? []
  const newest = all.reduce<Message | null>((a, m) => (!a || m.id > a.id ? m : a), null)
  const lastId = newest?.id

  useEffect(() => {
    if (!lastId) return
    if (!searching) bottomRef.current?.scrollIntoView({ block: 'end' })
    projectsApi
      .markRead(projectId)
      // Keep the Chats list in step (no unread badge, latest preview) without refetching every channel.
      .then(() =>
        queryClient.setQueriesData<ChatOverview>({ queryKey: ['chat-overview'] }, (old) =>
          old && old[projectId] ? { ...old, [projectId]: { unread: 0, last: newest } } : old,
        ),
      )
      .catch(() => {})
    // Runs once per new message, not on every poll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId, projectId, queryClient])

  const send = useSend(projectId, null, editing, () => setEditing(null))
  const remove = useMut((id: ID) => messagesApi.remove(id), { invalidate: [key] })
  const markRead = useMut(() => projectsApi.markRead(projectId), { invalidate: [['chat-overview']], success: 'Marked as read' })

  const needle = q.trim().toLowerCase()
  const shown = needle ? roots.filter((m) => m.message.toLowerCase().includes(needle)) : roots
  const thread = threadId ? all.find((m) => m.id === threadId) : null
  const members = project.data?.direct_members ?? []

  return (
    <div className={cn('flex min-h-[520px] flex-col gap-4', title ? 'h-[calc(100svh-7.5rem)]' : 'h-[min(680px,calc(100svh-17rem))]')}>
      <header className="flex shrink-0 items-center gap-3 rounded-[14px] bg-white px-5 py-3 shadow-card">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[15px] font-medium text-ink">
            Public Channel{title && <span className="font-normal text-body"> · {title}</span>}
          </h2>
          <div className="mt-1 flex items-center gap-2">
            {members.length > 0 ? (
              <>
                <AvatarStack people={members} max={7} />
                <span className="text-[11px] text-body">{members.length} members</span>
              </>
            ) : (
              <span className="text-[11px] text-body">Everyone on the project</span>
            )}
          </div>
        </div>
        <IconButton
          label={searching ? 'Close search' : 'Search messages'}
          onClick={() => {
            setSearching((v) => !v)
            setQ('')
          }}
        >
          {searching ? <X className="size-5" /> : <Search className="size-5" />}
        </IconButton>
        <div ref={menuRef} className="relative">
          <IconButton label="Channel options" onClick={() => setMenu((v) => !v)}>
            <EllipsisVertical className="size-5" />
          </IconButton>
          {menu && (
            <div role="menu" className="animate-pop-in absolute right-0 z-20 mt-1 w-48 rounded-xl border border-line bg-white p-1.5 shadow-pop">
              <button
                role="menuitem"
                onClick={() => {
                  setMenu(false)
                  markRead.mutate()
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] text-ink hover:bg-surface"
              >
                <CheckCheck className="size-4 text-body" /> Mark all as read
              </button>
              <Link role="menuitem" to={`/projects/${projectId}`} className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] text-ink hover:bg-surface">
                <FolderOpen className="size-4 text-body" /> Open project
              </Link>
            </div>
          )}
        </div>
      </header>
      {searching && (
        <input
          type="search"
          autoFocus
          aria-label="Search messages"
          placeholder="Search messages in this channel…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="-mt-2 h-10 shrink-0 rounded-xl border border-line bg-white px-4 text-[13px] text-ink outline-none focus:border-primary"
        />
      )}

      <div className="scrollbar-thin -mx-1 flex-1 overflow-y-auto px-1">
        <QueryState
          query={query}
          isEmpty={(d) => d.items.length === 0}
          empty={<EmptyState icon={MessagesSquare} title="No messages yet" message="Start the conversation with your project team." />}
        >
          {() => (
            <ul className="space-y-4 py-1">
              {needle && shown.length === 0 && <li className="py-8 text-center text-[13px] text-body">No messages match “{q}”.</li>}
              {shown.map((m, i) => {
                const mine = m.sender?.id === user?.id
                const prev = shown[i - 1]
                const newDay = !prev || new Date(prev.created_at ?? 0).toDateString() !== new Date(m.created_at ?? 0).toDateString()
                return (
                  <li key={m.id}>
                    {newDay && <p className="my-2 text-center text-[11px] text-body">{dayLabel(m.created_at)}</p>}
                    <Bubble
                      message={m}
                      mine={mine}
                      highlight={needle}
                      replies={replies.get(m.id)?.length ?? 0}
                      onThread={() => setThreadId(m.id)}
                      onEdit={mine ? () => setEditing(m) : undefined}
                      onDelete={mine ? () => remove.mutate(m.id) : undefined}
                    />
                  </li>
                )
              })}
            </ul>
          )}
        </QueryState>
        <div ref={bottomRef} />
      </div>

      <Composer key={editing?.id ?? 'new'} onSend={(text, file) => send.mutateAsync({ text, file })} sending={send.isPending} editing={editing} onCancelEdit={() => setEditing(null)} />

      {thread && <ThreadModal projectId={projectId} root={thread} replies={replies.get(thread.id) ?? []} onClose={() => setThreadId(null)} />}
    </div>
  )
}
