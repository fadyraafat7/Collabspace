import { useQuery } from '@tanstack/react-query'
import { Bell, CheckCheck, FolderOpen, Search, Send, Sparkles, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ActivityList } from '@/components/ActivityList'
import { FilesPanel } from '@/components/FilesPanel'
import { Button } from '@/components/ui/Button'
import { FilterSelect } from '@/components/ui/Form'
import { Card, EmptyState, PageHeader, Pagination, QueryState, Spinner } from '@/components/ui/Misc'
import { useDocumentTitle, useMut } from '@/lib/hooks'
import { useProjectOptions } from '@/lib/options'
import { miscApi, notificationsApi } from '@/lib/services'
import { cn, humanize, isObj, textOf, timeAgo } from '@/lib/utils'
import { ACTIVITY_CATEGORIES } from '@/types'

export function FilesPage() {
  useDocumentTitle('Files')
  return (
    <>
      <PageHeader title="Files" subtitle="Every document shared across your projects." />
      <FilesPanel />
    </>
  )
}

export function ActivityPage() {
  useDocumentTitle('Activity')
  const [category, setCategory] = useState('')
  const query = useQuery({
    queryKey: ['activities', category],
    queryFn: () => miscApi.activities({ category, per_page: 50 }),
  })
  return (
    <>
      <PageHeader
        title="Activity"
        subtitle="A running log of what's been happening."
        actions={
          <FilterSelect aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {ACTIVITY_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {humanize(c)}
              </option>
            ))}
          </FilterSelect>
        }
      />
      <Card className="p-5">
        <QueryState query={query}>{(d) => <ActivityList items={d.items} />}</QueryState>
      </Card>
    </>
  )
}

export function NotificationsPage() {
  useDocumentTitle('Notifications')
  const [page, setPage] = useState(1)
  const query = useQuery({ queryKey: ['notifications', 'list', page], queryFn: () => notificationsApi.list({ page }) })
  const invalidate = [['notifications']]
  const markRead = useMut((id: string) => notificationsApi.markRead(id), { invalidate })
  const markAll = useMut(() => notificationsApi.markAllRead(), { invalidate, success: 'All notifications marked as read' })
  const remove = useMut((id: string) => notificationsApi.remove(id), { invalidate })
  const hasUnread = query.data?.items.some((n) => !n.is_read)

  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle="Mentions, assignments and updates that need your attention."
        actions={
          <Button variant="outline" onClick={() => markAll.mutate()} loading={markAll.isPending} disabled={!hasUnread}>
            <CheckCheck className="size-4" /> Mark all as read
          </Button>
        }
      />
      <Card>
        <QueryState
          query={query}
          isEmpty={(d) => d.items.length === 0}
          empty={<EmptyState icon={Bell} title="You're all caught up" message="New notifications will show up here." />}
        >
          {({ items, meta }) => (
            <>
              <ul className="divide-y divide-line">
                {items.map((n) => (
                  <li key={n.id} className={cn('flex items-start gap-3 px-5 py-4', !n.is_read && 'bg-primary-soft/40')}>
                    <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.is_read ? 'bg-transparent' : 'bg-primary')} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-ink">{textOf(n.title) || humanize(textOf(n.type) || 'Notification')}</p>
                      {textOf(n.message) && <p className="mt-0.5 text-[13px] leading-relaxed text-body">{textOf(n.message)}</p>}
                      <p className="mt-1 text-[11px] text-muted">{timeAgo(n.created_at)}</p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      {!n.is_read && (
                        <Button variant="ghost" size="icon" aria-label="Mark as read" onClick={() => markRead.mutate(n.id)}>
                          <CheckCheck className="size-4" />
                        </Button>
                      )}
                      <Button variant="ghost" size="icon" aria-label="Dismiss notification" className="hover:text-danger" onClick={() => remove.mutate(n.id)}>
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
              <Pagination meta={meta} onPage={setPage} />
            </>
          )}
        </QueryState>
      </Card>
    </>
  )
}

const ROUTE_BY_TYPE: Record<string, (id: unknown) => string> = {
  project: (id) => `/projects/${id}`,
  task: () => '/tasks',
  team: (id) => `/teams/${id}`,
  meeting: (id) => `/meetings/${id}`,
  file: () => '/files',
  user: () => '/users',
}

/** Search results are grouped by type; accept either `{ type: [...] }` or a flat list with `type`. */
function groupResults(results: unknown): [string, Record<string, unknown>[]][] {
  const groups = new Map<string, Record<string, unknown>[]>()
  const push = (type: string, item: unknown) => {
    if (!isObj(item)) return
    const key = type.toLowerCase().replace(/s$/, '')
    groups.set(key, [...(groups.get(key) ?? []), item])
  }
  if (Array.isArray(results)) results.forEach((r) => isObj(r) && push(String(r.type ?? 'result'), r))
  else if (isObj(results)) {
    for (const [type, value] of Object.entries(results)) {
      const list = Array.isArray(value) ? value : isObj(value) && Array.isArray(value.items) ? value.items : []
      list.forEach((item) => push(type, item))
    }
  }
  return [...groups.entries()]
}

export function SearchPage() {
  const [params] = useSearchParams()
  const q = params.get('q')?.trim() ?? ''
  useDocumentTitle(q ? `Search: ${q}` : 'Search')
  const query = useQuery({ queryKey: ['search', q], queryFn: () => miscApi.search(q), enabled: q.length > 0 })

  return (
    <>
      <PageHeader title="Search" subtitle={q ? `Results for “${q}”` : 'Use the search bar above to find projects, tasks and people.'} />
      {q && (
        <QueryState
          query={query}
          isEmpty={(d) => groupResults(d.results).length === 0}
          empty={
            <Card>
              <EmptyState icon={Search} title="No results" message={`Nothing matched “${q}”. Check the spelling or try a broader term.`} />
            </Card>
          }
        >
          {(d) => (
            <div className="space-y-5">
              {groupResults(d.results).map(([type, items]) => (
                <Card key={type}>
                  <h2 className="px-5 pt-4 pb-2 text-[13px] font-semibold tracking-wide text-body uppercase">
                    {humanize(type)}s <span className="font-normal">({items.length})</span>
                  </h2>
                  <ul className="divide-y divide-line">
                    {items.map((item, i) => {
                      const to = typeof item.url === 'string' && item.url.startsWith('/') ? item.url : (ROUTE_BY_TYPE[type]?.(item.id) ?? '#')
                      return (
                        <li key={i}>
                          <Link to={to} className="block px-5 py-3 hover:bg-surface">
                            <p className="text-sm font-medium text-ink">{textOf(item)}</p>
                            {typeof item.description === 'string' && item.description !== textOf(item) && (
                              <p className="mt-0.5 line-clamp-1 text-[13px] text-body">{item.description}</p>
                            )}
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                </Card>
              ))}
            </div>
          )}
        </QueryState>
      )}
    </>
  )
}

interface Turn {
  role: 'user' | 'assistant'
  text: string
  actions?: string[]
  failed?: boolean
}

const SUGGESTIONS = ['Which tasks are overdue?', 'Summarise the status of my projects', 'What meetings do I have this week?']

export function AssistantPage() {
  useDocumentTitle('AI Assistant')
  const projects = useProjectOptions()
  const [projectId, setProjectId] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const [text, setText] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)

  const ask = useMut((query: string) => miscApi.askAi(query, projectId ? Number(projectId) : null), {
    silent: true,
    onSuccess: (data) =>
      setTurns((t) => [
        ...t,
        { role: 'assistant', text: data?.answer || 'I couldn’t find an answer to that.', actions: (data?.suggested_actions ?? []).map(textOf).filter(Boolean) },
      ]),
  })

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [turns, ask.isPending])

  const send = (query: string) => {
    if (!query.trim() || ask.isPending) return
    setTurns((t) => [...t, { role: 'user', text: query.trim() }])
    setText('')
    ask.mutate(query.trim(), {
      onError: () => setTurns((t) => [...t, { role: 'assistant', text: 'The assistant is unavailable right now. Please try again.', failed: true }]),
    })
  }
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    send(text)
  }

  return (
    <>
      <PageHeader
        title="AI Assistant"
        subtitle="Ask about your projects, tasks, sprints and meetings."
        actions={
          <FilterSelect aria-label="Limit to a project" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">All projects</option>
            {projects.data?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </FilterSelect>
        }
      />
      <Card className="flex h-[calc(100svh-15rem)] min-h-96 flex-col overflow-hidden">
        <div className="scrollbar-thin flex-1 overflow-y-auto p-5" aria-live="polite">
          {turns.length === 0 ? (
            <EmptyState
              icon={Sparkles}
              title="How can I help?"
              message="Answers are grounded in your workspace data."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} onClick={() => send(s)} className="rounded-full border border-line px-3.5 py-1.5 text-[13px] text-ink hover:border-primary hover:text-primary">
                      {s}
                    </button>
                  ))}
                </div>
              }
            />
          ) : (
            <ul className="mx-auto max-w-3xl space-y-4">
              {turns.map((t, i) => (
                <li key={i} className={cn('flex', t.role === 'user' && 'justify-end')}>
                  <div
                    className={cn(
                      'max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap',
                      t.role === 'user' ? 'rounded-tr-sm bg-primary text-white' : 'rounded-tl-sm bg-surface text-ink',
                      t.failed && 'bg-danger-soft text-danger',
                    )}
                  >
                    {t.text}
                    {!!t.actions?.length && (
                      <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[13px] text-body">
                        {t.actions.map((a, j) => (
                          <li key={j}>{a}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </li>
              ))}
              {ask.isPending && (
                <li className="flex items-center gap-2 text-[13px] text-body">
                  <Spinner className="size-4" /> Thinking…
                </li>
              )}
            </ul>
          )}
          <div ref={bottomRef} />
        </div>
        <form onSubmit={onSubmit} className="flex gap-2 border-t border-line p-3 sm:p-4">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Ask a question…"
            aria-label="Question"
            className="h-10 flex-1 rounded-full border border-line bg-surface px-4 text-sm outline-none placeholder:text-muted focus:border-primary focus:bg-white"
          />
          <Button type="submit" size="icon" className="size-10" aria-label="Send" disabled={!text.trim() || ask.isPending}>
            <Send className="size-4" />
          </Button>
        </form>
      </Card>
    </>
  )
}

export function NotFoundPage() {
  useDocumentTitle('Page not found')
  return (
    <div className="flex min-h-svh items-center justify-center bg-surface p-6">
      <EmptyState
        icon={FolderOpen}
        title="Page not found"
        message="The page you're looking for doesn't exist or was moved."
        action={
          <Link to="/dashboard" className="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-semibold text-white hover:bg-primary-hover">
            Back to dashboard
          </Link>
        }
      />
    </div>
  )
}
