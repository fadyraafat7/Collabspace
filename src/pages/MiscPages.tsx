import { useQuery } from '@tanstack/react-query'
import { Bell, CheckCheck, FolderOpen, Search, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ActivityList } from '@/components/ActivityList'
import { FilesPanel } from '@/components/FilesPanel'
import { Button } from '@/components/ui/Button'
import { FilterSelect } from '@/components/ui/Form'
import { Card, EmptyState, PageHeader, Pagination, QueryState } from '@/components/ui/Misc'
import { useDocumentTitle, useMut } from '@/lib/hooks'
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
