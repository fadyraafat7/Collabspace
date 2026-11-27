import { useQuery } from '@tanstack/react-query'
import { CornerUpLeft, MessageSquare, Paperclip, Pencil, Send, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { Avatar, Card, EmptyState, QueryState } from '@/components/ui/Misc'
import { useAuth } from '@/context/AuthContext'
import { useMut } from '@/lib/hooks'
import { messagesApi, projectsApi } from '@/lib/services'
import { cn, formatDate, timeAgo } from '@/lib/utils'
import type { ID, Message } from '@/types'

/** Project channel. Polls for new messages; own messages can be edited or deleted. */
export function ProjectChat({ projectId }: { projectId: ID }) {
  const { user } = useAuth()
  const key = ['messages', projectId]
  const query = useQuery({
    queryKey: key,
    queryFn: () => projectsApi.messages(projectId, { per_page: 100 }),
    refetchInterval: 8000,
  })
  const [text, setText] = useState('')
  const [replyTo, setReplyTo] = useState<Message | null>(null)
  const [editing, setEditing] = useState<Message | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  // The API may return newest-first; always render oldest → newest.
  const messages = useMemo(
    () => [...(query.data?.items ?? [])].sort((a, b) => a.id - b.id),
    [query.data],
  )
  const lastId = messages.at(-1)?.id

  useEffect(() => {
    if (!lastId) return
    bottomRef.current?.scrollIntoView({ block: 'end' })
    projectsApi.markRead(projectId).catch(() => {})
  }, [lastId, projectId])

  const reset = () => {
    setText('')
    setReplyTo(null)
    setEditing(null)
  }
  const send = useMut(
    (message: string) =>
      editing ? messagesApi.update(editing.id, message) : projectsApi.sendMessage(projectId, { message, parent_id: replyTo?.id }),
    { invalidate: [key], onSuccess: reset },
  )
  const remove = useMut((id: ID) => messagesApi.remove(id), { invalidate: [key] })

  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    const message = text.trim()
    if (message && !send.isPending) send.mutate(message)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      submit()
    }
    if (e.key === 'Escape') reset()
  }

  return (
    <Card className="flex h-[min(640px,calc(100svh-17rem))] min-h-96 flex-col overflow-hidden">
      <div className="scrollbar-thin flex-1 overflow-y-auto px-4 py-4 sm:px-5">
        <QueryState
          query={query}
          isEmpty={(d) => d.items.length === 0}
          empty={<EmptyState icon={MessageSquare} title="No messages yet" message="Start the conversation with your project team." />}
        >
          {() => (
            <ul className="space-y-4">
              {messages.map((m, i) => {
                const mine = m.sender?.id === user?.id
                const day = formatDate(m.created_at)
                const showDay = i === 0 || day !== formatDate(messages[i - 1].created_at)
                return (
                  <li key={m.id}>
                    {showDay && (
                      <div className="my-3 flex items-center gap-3 text-[11px] text-body">
                        <span className="h-px flex-1 bg-line" />
                        {day}
                        <span className="h-px flex-1 bg-line" />
                      </div>
                    )}
                    <div className={cn('group flex gap-2.5', mine && 'flex-row-reverse')}>
                      <Avatar name={m.sender?.name} src={m.sender?.avatar_url} />
                      <div className={cn('max-w-[78%] min-w-0', mine && 'text-right')}>
                        <p className="mb-1 text-[11px] text-body">
                          <span className="font-semibold text-ink">{mine ? 'You' : m.sender?.name}</span> · {timeAgo(m.created_at)}
                          {m.is_edited && ' · edited'}
                        </p>
                        <div
                          className={cn(
                            'inline-block rounded-2xl px-3.5 py-2 text-left text-sm leading-relaxed break-words whitespace-pre-wrap',
                            mine ? 'rounded-tr-sm bg-primary text-white' : 'rounded-tl-sm bg-surface text-ink',
                          )}
                        >
                          {m.parent && (
                            <p className={cn('mb-1.5 line-clamp-2 border-l-2 pl-2 text-xs', mine ? 'border-white/60 text-white/85' : 'border-primary text-body')}>
                              <span className="font-semibold">{m.parent.sender_name}: </span>
                              {m.parent.message}
                            </p>
                          )}
                          {m.message}
                          {m.attachment && (
                            <a href={m.attachment.url} target="_blank" rel="noreferrer" className="mt-1.5 flex items-center gap-1.5 text-xs underline">
                              <Paperclip className="size-3" /> {m.attachment.name}
                            </a>
                          )}
                        </div>
                        <div className={cn('mt-1 flex gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100', mine && 'justify-end')}>
                          <ChatAction label="Reply" onClick={() => { setEditing(null); setReplyTo(m) }}>
                            <CornerUpLeft className="size-3.5" />
                          </ChatAction>
                          {mine && (
                            <>
                              <ChatAction label="Edit" onClick={() => { setReplyTo(null); setEditing(m); setText(m.message) }}>
                                <Pencil className="size-3.5" />
                              </ChatAction>
                              <ChatAction label="Delete" onClick={() => remove.mutate(m.id)}>
                                <Trash2 className="size-3.5" />
                              </ChatAction>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </QueryState>
        <div ref={bottomRef} />
      </div>

      <form onSubmit={submit} className="border-t border-line p-3 sm:p-4">
        {(replyTo || editing) && (
          <div className="mb-2 flex items-center gap-2 rounded-lg bg-surface px-3 py-1.5 text-xs text-body">
            <span className="min-w-0 flex-1 truncate">
              {editing ? 'Editing your message' : `Replying to ${replyTo?.sender?.name}: ${replyTo?.message}`}
            </span>
            <button type="button" onClick={reset} aria-label="Cancel" className="text-body hover:text-ink">
              <X className="size-3.5" />
            </button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            rows={1}
            placeholder="Write a message…"
            aria-label="Message"
            className="max-h-32 min-h-10 flex-1 resize-none rounded-2xl border border-line bg-surface px-4 py-2.5 text-sm outline-none placeholder:text-muted focus:border-primary focus:bg-white"
          />
          <Button type="submit" size="icon" className="size-10" aria-label="Send message" loading={send.isPending} disabled={!text.trim()}>
            {!send.isPending && <Send className="size-4" />}
          </Button>
        </div>
      </form>
    </Card>
  )
}

function ChatAction({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex size-6 items-center justify-center rounded-md text-body hover:bg-surface hover:text-ink"
    >
      {children}
    </button>
  )
}
