import { useQuery } from '@tanstack/react-query'
import { CalendarDays, Clock, ExternalLink, Plus, Users } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { FilterSelect } from '@/components/ui/Form'
import { Badge, Card, EmptyState, PageHeader, Pagination, QueryState } from '@/components/ui/Misc'
import { useDocumentTitle } from '@/lib/hooks'
import { meetingsApi } from '@/lib/services'
import { useCanManage } from '@/context/AuthContext'
import { formatDate, formatTime, num } from '@/lib/utils'
import { MeetingFormModal } from '@/pages/meetings/MeetingFormModal'
import { MEETING_STATUSES, type ID } from '@/types'

/** Meeting cards with a schedule button. Also embedded in a project's Meetings tab. */
export function MeetingsList({ projectId }: { projectId?: ID }) {
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [creating, setCreating] = useState(false)
  const params = { project_id: projectId, status, page }
  const query = useQuery({ queryKey: ['meetings', params], queryFn: () => meetingsApi.list(params) })
  const canManage = useCanManage()
  const newButton = canManage && (
    <Button onClick={() => setCreating(true)} size={projectId ? 'sm' : 'md'}>
      <Plus className="size-4" /> Schedule meeting
    </Button>
  )

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <FilterSelect
          aria-label="Filter by status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value)
            setPage(1)
          }}
        >
          <option value="">All statuses</option>
          {MEETING_STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </FilterSelect>
        {newButton}
      </div>
      <QueryState
        query={query}
        isEmpty={(d) => d.items.length === 0}
        empty={
          <Card>
            <EmptyState icon={CalendarDays} title={status ? `No ${status.toLowerCase()} meetings` : 'No meetings yet'} message={canManage ? 'Schedule a meeting to bring the team together.' : 'Meetings you are invited to will show up here.'} />
          </Card>
        }
      >
        {({ items, meta }) => (
          <>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {items.map((m) => (
                <Card key={m.id} className="flex flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <Link to={`/meetings/${m.id}`} className="line-clamp-1 text-[15px] font-semibold text-ink hover:text-primary">
                      {m.title}
                    </Link>
                    <Badge>{m.status}</Badge>
                  </div>
                  {m.project && <p className="mt-0.5 text-xs text-body">{m.project.name}</p>}
                  <dl className="mt-3.5 space-y-1.5 text-[13px] text-body">
                    <div className="flex items-center gap-2">
                      <CalendarDays className="size-4" aria-hidden />
                      <dd>{formatDate(m.meeting_date ?? m.date)}</dd>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="size-4" aria-hidden />
                      <dd>
                        {formatTime(m.start_time)} – {formatTime(m.end_time)}
                      </dd>
                    </div>
                    <div className="flex items-center gap-2">
                      <Users className="size-4" aria-hidden />
                      <dd>{num(m.participants_count, m.participants?.length ?? 0)} participants</dd>
                    </div>
                  </dl>
                  <div className="mt-4 flex gap-2 border-t border-line pt-3.5">
                    <Link to={`/meetings/${m.id}`} className="inline-flex h-8 flex-1 items-center justify-center rounded-full border border-line text-[13px] font-semibold text-ink hover:bg-surface">
                      Details
                    </Link>
                    {m.meeting_link && m.status !== 'Cancelled' && (
                      <a href={m.meeting_link} target="_blank" rel="noreferrer" className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full bg-primary text-[13px] font-semibold text-white hover:bg-primary-hover">
                        Join <ExternalLink className="size-3.5" />
                      </a>
                    )}
                  </div>
                </Card>
              ))}
            </div>
            <Pagination meta={meta} onPage={setPage} />
          </>
        )}
      </QueryState>
      <MeetingFormModal open={creating} onClose={() => setCreating(false)} projectId={projectId} />
    </>
  )
}

export function MeetingsPage() {
  useDocumentTitle('Meetings')
  return (
    <>
      <PageHeader title="Meetings" subtitle="Schedule sessions, take notes and capture AI summaries." />
      <MeetingsList />
    </>
  )
}
