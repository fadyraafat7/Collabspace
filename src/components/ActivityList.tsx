import { CalendarDays, FileText, FolderKanban, History, KeyRound, ListChecks, MessageSquare, Sparkles, type LucideIcon } from 'lucide-react'
import { EmptyState } from '@/components/ui/Misc'
import { humanize, timeAgo } from '@/lib/utils'
import type { Activity, ActivityCategory } from '@/types'

const icons: Record<ActivityCategory, LucideIcon> = {
  auth: KeyRound,
  project: FolderKanban,
  task: ListChecks,
  file: FileText,
  chat: MessageSquare,
  meeting: CalendarDays,
  ai: Sparkles,
}

export function ActivityList({ items }: { items: Activity[] }) {
  if (!items.length) return <EmptyState compact icon={History} title="No activity yet" />
  return (
    <ul className="space-y-3.5">
      {items.map((a) => {
        const Icon = icons[a.category] ?? History
        return (
          <li key={a.id} className="flex gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface text-body">
              <Icon className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] leading-snug text-ink">
                {a.user?.name && <span className="font-semibold">{a.user.name} </span>}
                {a.description || humanize(a.action)}
              </p>
              <p className="mt-0.5 text-[11px] text-body">{timeAgo(a.created_at)}</p>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
