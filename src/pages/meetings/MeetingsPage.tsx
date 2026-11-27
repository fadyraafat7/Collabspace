import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { PillSelect } from '@/components/ui/Form'
import { AvatarStack, QueryState } from '@/components/ui/Misc'
import { useCanManage } from '@/context/AuthContext'
import { useDocumentTitle, useNow } from '@/lib/hooks'
import { meetingsApi } from '@/lib/services'
import { cn } from '@/lib/utils'
import { MeetingFormModal } from '@/pages/meetings/MeetingFormModal'
import type { Meeting } from '@/types'

const DAY = 86_400_000
const HOUR_PX = 116

/**
 * The API ignores date-range filters, so load every meeting (page by page) and
 * place them on the calendar in the browser. Workspaces have dozens, not thousands.
 */
async function fetchAllMeetings(): Promise<Meeting[]> {
  const all: Meeting[] = []
  for (let page = 1; page <= 20; page++) {
    const { items, meta } = await meetingsApi.list({ per_page: 100, page })
    all.push(...items)
    if (!meta || page >= meta.last_page) break
  }
  return all
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
/** Weeks start on Sunday (the Sun–Thu work week). */
const startOfWeek = (d: Date) => new Date(startOfDay(d).getTime() - d.getDay() * DAY)
const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const hourOf = (t?: string) => Number(/^(\d{1,2})/.exec(t ?? '')?.[1] ?? NaN)
const minutesOf = (t?: string) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(t ?? '')
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN
}

function clock(t?: string, withPeriod = true) {
  const mins = minutesOf(t)
  if (Number.isNaN(mins)) return ''
  const h = Math.floor(mins / 60)
  const m = mins % 60
  const h12 = h % 12 || 12
  return `${h12}:${String(m).padStart(2, '0')}${withPeriod ? (h < 12 ? ' AM' : ' PM') : ''}`
}
/** "1:00 - 1:30 PM", or "11:30 AM - 12:30 PM" when the period changes. */
function timeRange(start?: string, end?: string) {
  if (!end) return clock(start)
  const samePeriod = minutesOf(start) < 720 === minutesOf(end) < 720
  return `${clock(start, !samePeriod)} - ${clock(end)}`
}

const WEEK_LABELS: Record<number, string> = { [-1]: 'Last Week', 0: 'This Week', 1: 'Next Week' }

function MeetingCard({ meeting: m }: { meeting: Meeting }) {
  const people = m.participants ?? []
  const done = m.status === 'Completed' || m.status === 'Cancelled'
  return (
    <div className={cn('rounded-xl bg-white p-2.5 shadow-card transition-shadow hover:shadow-pop', m.status === 'Cancelled' && 'opacity-60')}>
      <Link to={`/meetings/${m.id}`} className="block">
        <p className={cn('truncate text-[13px] font-medium text-ink hover:text-primary', m.status === 'Cancelled' && 'line-through')}>{m.title}</p>
        <p className="mt-1 text-[11px] text-body">{timeRange(m.start_time, m.end_time)}</p>
      </Link>
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <AvatarStack people={people} max={2} />
        {m.meeting_link && !done ? (
          <a href={m.meeting_link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] font-medium text-ink hover:text-primary">
            Join <Plus className="size-3" />
          </a>
        ) : (
          <span className="text-[11px] text-body">{m.status}</span>
        )}
      </div>
    </div>
  )
}

export function MeetingsPage() {
  useDocumentTitle('Meetings')
  const canManage = useCanManage()
  const [params, setParams] = useSearchParams()
  const offset = Number(params.get('week')) || 0
  const setOffset = (n: number) => setParams(n ? { week: String(n) } : {}, { replace: true })
  const [creating, setCreating] = useState<{ date?: string; start?: string } | null>(null)
  const query = useQuery({ queryKey: ['meetings', 'all'], queryFn: fetchAllMeetings })

  const now = useNow()
  const today = startOfDay(new Date(now))
  const weekStart = new Date(startOfWeek(today).getTime() + offset * 7 * DAY)
  const week = Array.from({ length: 7 }, (_, i) => new Date(weekStart.getTime() + i * DAY))

  const byDay = useMemo(() => {
    const map = new Map<string, Meeting[]>()
    for (const m of query.data ?? []) {
      const key = (m.meeting_date ?? m.date ?? '').slice(0, 10)
      map.set(key, [...(map.get(key) ?? []), m])
    }
    for (const list of map.values()) list.sort((a, b) => minutesOf(a.start_time) - minutesOf(b.start_time))
    return map
  }, [query.data])

  // Sun–Thu always; Fri/Sat only when something is scheduled on them.
  const days = week.filter((d, i) => i < 5 || (byDay.get(isoDate(d))?.length ?? 0) > 0)
  const weekMeetings = days.flatMap((d) => byDay.get(isoDate(d)) ?? [])
  const hours = weekMeetings.map((m) => hourOf(m.start_time)).filter((h) => !Number.isNaN(h))
  const firstHour = Math.min(9, ...hours)
  const lastHour = Math.max(17, ...hours)
  const rows = Array.from({ length: lastHour - firstHour + 1 }, (_, i) => firstHour + i)

  const monthLabel = weekStart.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const weekLabel = WEEK_LABELS[offset]

  return (
    <>
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] font-semibold tracking-tight text-ink">Meetings</h1>
        {canManage && (
          <Button onClick={() => setCreating({})} className="h-11 rounded-full px-5">
            Add Meeting <Plus className="size-4" />
          </Button>
        )}
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button onClick={() => setOffset(offset - 1)} aria-label="Previous week" className="flex size-8 items-center justify-center rounded-full text-ink hover:bg-white">
            <ChevronLeft className="size-5" />
          </button>
          <h2 className="min-w-44 text-center text-xl font-medium text-ink" aria-live="polite">
            {monthLabel}
          </h2>
          <button onClick={() => setOffset(offset + 1)} aria-label="Next week" className="flex size-8 items-center justify-center rounded-full text-ink hover:bg-white">
            <ChevronRight className="size-5" />
          </button>
        </div>
        <PillSelect aria-label="Week" value={String(offset)} onChange={(e) => setOffset(Number(e.target.value))} className="w-40">
          {!weekLabel && <option value={offset}>Week of {weekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</option>}
          <option value="-1">Last Week</option>
          <option value="0">This Week</option>
          <option value="1">Next Week</option>
        </PillSelect>
      </div>

      <QueryState query={query}>
        {() => (
          <div className="scrollbar-thin overflow-x-auto pb-2">
            <div className="grid min-w-[760px]" style={{ gridTemplateColumns: `72px repeat(${days.length}, minmax(130px, 1fr))` }}>
              {/* Header row */}
              <div className="flex items-end justify-center pb-3 text-[13px] font-medium text-ink">Time</div>
              {days.map((d) => {
                const isToday = d.getTime() === today.getTime()
                return (
                  <div key={d.getTime()} className={cn('pt-3 pb-3 text-center leading-tight', isToday && 'rounded-t-xl bg-primary-soft')}>
                    <p className={cn('text-[13px] font-medium', isToday ? 'text-primary' : 'text-ink')}>
                      {isToday ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short' })}
                    </p>
                    <p className={cn('text-[13px]', isToday ? 'font-semibold text-primary' : 'text-body')}>{d.getDate()}</p>
                  </div>
                )
              })}

              {/* Hour rows */}
              {rows.map((h, ri) => (
                <div key={h} className="contents">
                  <div className="flex items-center justify-center border-t border-line text-[13px] font-medium text-ink" style={{ minHeight: HOUR_PX }}>
                    {String(h).padStart(2, '0')}:00
                  </div>
                  {days.map((d) => {
                    const isToday = d.getTime() === today.getTime()
                    const inSlot = (byDay.get(isoDate(d)) ?? []).filter((m) => hourOf(m.start_time) === h)
                    const past = d.getTime() + (h + 1) * 3_600_000 < now
                    return (
                      <div
                        key={d.getTime()}
                        className={cn(
                          'group/slot relative space-y-2 border-t border-l border-line p-1.5',
                          isToday && 'bg-primary-soft',
                          isToday && ri === rows.length - 1 && 'rounded-b-xl',
                        )}
                        style={{ minHeight: HOUR_PX }}
                      >
                        {inSlot.map((m) => (
                          <MeetingCard key={m.id} meeting={m} />
                        ))}
                        {canManage && !past && inSlot.length === 0 && (
                          <button
                            onClick={() => setCreating({ date: isoDate(d), start: `${String(h).padStart(2, '0')}:00` })}
                            aria-label={`Add meeting on ${d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })} at ${h}:00`}
                            className="absolute inset-1.5 flex items-center justify-center rounded-lg text-[11px] font-medium text-primary opacity-0 transition-opacity group-hover/slot:opacity-100 hover:bg-white/70 focus-visible:opacity-100"
                          >
                            <Plus className="mr-1 size-3.5" /> Add meeting
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
            {weekMeetings.length === 0 && <p className="mt-4 text-center text-[13px] text-body">No meetings scheduled this week.</p>}
          </div>
        )}
      </QueryState>

      <MeetingFormModal open={!!creating} onClose={() => setCreating(null)} defaults={creating ?? undefined} />
    </>
  )
}
