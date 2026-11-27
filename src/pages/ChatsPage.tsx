import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, MessagesSquare, Search, X } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Avatar, Card, EmptyState, QueryState } from '@/components/ui/Misc'
import { useDocumentTitle } from '@/lib/hooks'
import { useProjectOptions } from '@/lib/options'
import { projectsApi } from '@/lib/services'
import { cn } from '@/lib/utils'
import { ProjectChat } from '@/pages/projects/ProjectChat'
import type { ID, Message } from '@/types'

export interface ChannelSummary {
  unread: number
  last: Message | null
}
export type ChatOverview = Record<ID, ChannelSummary>

/**
 * The API has no "list my conversations" endpoint, so each channel's latest message and
 * unread count are fetched per project, a few at a time: firing them all at once trips
 * the server's limits. A channel that fails to load simply shows no preview.
 */
async function fetchOverview(ids: ID[], concurrency = 3): Promise<ChatOverview> {
  const overview: ChatOverview = {}
  const queue = [...ids]
  const worker = async () => {
    for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
      const [latest, unread] = await Promise.allSettled([projectsApi.messages(id, { per_page: 1 }), projectsApi.unreadCount(id)])
      overview[id] = {
        last: latest.status === 'fulfilled' ? (latest.value.items[0] ?? null) : null,
        unread: unread.status === 'fulfilled' ? (unread.value.unread_count ?? 0) : 0,
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, ids.length) }, worker))
  return overview
}

/** "5:22 pm" today, the weekday within a week, otherwise "Nov 12". */
function chatTime(value?: string | null): string {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const now = new Date()
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase()
  if (now.getTime() - d.getTime() < 6 * 86_400_000) return d.toLocaleDateString('en-US', { weekday: 'short' })
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

type View = 'inbox' | 'projects'

/** Every project has one channel. Pick one on the left to open it. */
export function ChatsPage() {
  useDocumentTitle('Chats')
  const projects = useProjectOptions()
  const [params, setParams] = useSearchParams()
  const [view, setView] = useState<View>('projects')
  const [searching, setSearching] = useState(false)
  const [search, setSearch] = useState('')

  const ids = projects.data?.map((p) => p.id) ?? []
  const overview = useQuery({
    queryKey: ['chat-overview', ids.join()],
    queryFn: () => fetchOverview(ids),
    enabled: ids.length > 0,
    refetchInterval: 60_000,
  })
  const selectedId = Number(params.get('project')) || null
  const select = (id: ID | null) => setParams(id ? { project: String(id) } : {}, { replace: true })

  return (
    <QueryState
      query={projects}
      isEmpty={(items) => items.length === 0}
      empty={
        <Card>
          <EmptyState icon={MessagesSquare} title="No chats yet" message="A channel opens for every project you belong to." />
        </Card>
      }
    >
      {(items) => {
        const selected = items.find((p) => p.id === selectedId) ?? null
        const info = (id: ID) => overview.data?.[id]
        const q = search.trim().toLowerCase()
        const lastTime = (id: ID) => (info(id)?.last?.created_at ? new Date(info(id)!.last!.created_at!).getTime() : 0)
        let list = items.filter((p) => !q || p.name.toLowerCase().includes(q))
        // Inbox = channels with messages you haven't read (the API has no direct messages).
        if (view === 'inbox') list = list.filter((p) => (info(p.id)?.unread ?? 0) > 0 || p.id === selectedId)
        // Most recent conversation first; channels with no messages yet go last.
        list = list.toSorted((a, b) => lastTime(b.id) - lastTime(a.id))
        const inboxCount = items.filter((p) => (info(p.id)?.unread ?? 0) > 0).length

        return (
          <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
            <Card className={cn('flex h-[calc(100svh-7.5rem)] min-h-[520px] flex-col overflow-hidden', selected && 'hidden lg:flex')}>
              <div className="px-5 pt-5">
                <div className="flex items-center justify-between gap-2">
                  <h1 className="text-[32px] leading-10 font-semibold tracking-tight text-ink">Chats</h1>
                  <button
                    onClick={() => {
                      setSearching((v) => !v)
                      setSearch('')
                    }}
                    aria-label={searching ? 'Close search' : 'Search chats'}
                    className="flex size-9 items-center justify-center rounded-full text-ink hover:bg-surface"
                  >
                    {searching ? <X className="size-5" /> : <Search className="size-5" />}
                  </button>
                </div>
                {searching && (
                  <input
                    type="search"
                    autoFocus
                    aria-label="Search chats"
                    placeholder="Search projects…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="mt-3 h-9 w-full rounded-full border border-line bg-surface px-4 text-[13px] text-ink outline-none focus:border-primary focus:bg-white"
                  />
                )}
                <div role="tablist" aria-label="Chat folders" className="mt-3 mb-2 flex gap-1 rounded-lg bg-surface p-1">
                  {(['inbox', 'projects'] as const).map((v) => (
                    <button
                      key={v}
                      role="tab"
                      aria-selected={view === v}
                      onClick={() => setView(v)}
                      className={cn(
                        'flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-[15px] font-semibold transition-colors',
                        view === v ? 'bg-white text-ink shadow-card' : 'text-body hover:text-ink',
                      )}
                    >
                      {v === 'inbox' ? 'Inbox' : 'Project Chats'}
                      {v === 'inbox' && inboxCount > 0 && (
                        <span className="rounded-full bg-primary px-1.5 text-[10px] leading-4 font-semibold text-white tabular-nums">{inboxCount}</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <ul className="scrollbar-thin flex-1 overflow-y-auto px-2 pb-3">
                {list.length === 0 && (
                  <li className="px-3 py-8 text-center text-[13px] text-body">
                    {view === 'inbox' ? "You're all caught up." : q ? 'No channels match your search.' : 'No channels yet.'}
                  </li>
                )}
                {list.map((p) => {
                  const ch = info(p.id)
                  const active = p.id === selectedId
                  const unread = active ? 0 : (ch?.unread ?? 0)
                  const preview = ch?.last ? (
                    <span className="truncate">{ch.last.message}</span>
                  ) : (
                    <span className="truncate text-muted">{overview.isPending ? 'Loading…' : 'No messages yet'}</span>
                  )
                  const stamp = (
                    <span className={cn('shrink-0 text-[10px]', unread ? 'font-semibold text-primary' : 'text-body')}>{chatTime(ch?.last?.created_at)}</span>
                  )
                  const badge = unread > 0 && (
                    <span className="shrink-0 rounded-full bg-primary px-1.5 text-[10px] leading-4 font-semibold text-white tabular-nums" aria-label={`${unread} unread`}>
                      {unread > 99 ? '99+' : unread}
                    </span>
                  )

                  if (view === 'inbox') {
                    return (
                      <li key={p.id}>
                        <button
                          onClick={() => select(p.id)}
                          aria-current={active}
                          className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors', active ? 'bg-surface' : 'hover:bg-surface/70')}
                        >
                          <Avatar name={ch?.last?.sender?.name ?? p.name} src={ch?.last?.sender?.avatar_url} size="md" className="size-11 ring-0" />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-baseline justify-between gap-2">
                              <span className={cn('truncate text-[15px] text-ink', unread ? 'font-semibold' : 'font-medium')}>{p.name}</span>
                              {stamp}
                            </span>
                            <span className="mt-1 flex items-center justify-between gap-2 text-xs text-body">
                              <span className="min-w-0 truncate">
                                {ch?.last?.sender?.name && <span className="text-ink">{ch.last.sender.name.split(' ')[0]}: </span>}
                                {preview}
                              </span>
                              {badge}
                            </span>
                          </span>
                        </button>
                      </li>
                    )
                  }

                  return (
                    <li key={p.id} className={cn('my-1 rounded-xl', active && 'bg-surface')}>
                      <button
                        onClick={() => select(p.id)}
                        aria-current={active}
                        className={cn('w-full rounded-xl px-3 py-3 text-left transition-colors', !active && 'hover:bg-surface/70')}
                      >
                        <span className="flex items-baseline justify-between gap-2">
                          <span className={cn('truncate text-[17px] text-ink', unread ? 'font-semibold' : 'font-medium')}>{p.name}</span>
                          {!active && stamp}
                        </span>
                        {/* Each project has a single channel in the API; it is listed under the project. */}
                        <span className={cn('mt-1 block', active && 'rounded-lg bg-white px-2.5 py-2 shadow-card')}>
                          <span className="flex items-center justify-between gap-2">
                            <span className={cn('text-[13px]', active ? 'font-semibold text-primary' : 'text-ink')}>Public Channel</span>
                            {active ? stamp : badge}
                          </span>
                          <span className="mt-1 flex items-center gap-1.5 text-[11px] text-body">
                            {ch?.last && <Avatar name={ch.last.sender?.name} src={ch.last.sender?.avatar_url} size="xs" className="size-4 text-[7px] ring-0" />}
                            {preview}
                          </span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </Card>

            {selected ? (
              <div className="min-w-0">
                <button onClick={() => select(null)} className="mb-3 inline-flex items-center gap-1.5 text-[13px] text-body hover:text-ink lg:hidden">
                  <ArrowLeft className="size-4" /> All chats
                </button>
                <ProjectChat key={selected.id} projectId={selected.id} title={selected.name} />
              </div>
            ) : (
              <div className="hidden min-h-[520px] items-center justify-center lg:flex">
                <div className="text-center">
                  <MessagesSquare className="mx-auto mb-3 size-8 text-muted" aria-hidden />
                  <p className="text-xl text-ink">Select Chat</p>
                  <p className="mt-1 text-[13px] text-body">Pick a project channel on the left to start talking.</p>
                </div>
              </div>
            )}
          </div>
        )
      }}
    </QueryState>
  )
}
