import { AlertTriangle, ChevronLeft, ChevronRight, Inbox, Loader2, Search, type LucideIcon } from 'lucide-react'
import { useState, type HTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { getErrorMessage } from '@/lib/api'
import { cn, initials } from '@/lib/utils'
import type { Meta } from '@/types'

export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('rounded-[14px] border border-line bg-white shadow-card', className)} {...rest} />
}

export function CardHeader({ title, action, className }: { title: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-center justify-between gap-3 px-5 pt-4 pb-3', className)}>
      <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
      {action}
    </div>
  )
}

interface PageHeaderProps {
  title: string
  subtitle?: string
  actions?: ReactNode
}

export function PageHeader({ title, subtitle, actions }: PageHeaderProps) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-body">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

type Tone = 'gray' | 'blue' | 'green' | 'amber' | 'red' | 'violet'

const tones: Record<Tone, string> = {
  gray: 'bg-surface text-body border-line',
  blue: 'bg-primary-soft text-primary border-primary/15',
  green: 'bg-success-soft text-success border-success/15',
  amber: 'bg-warning-soft text-warning border-warning/15',
  red: 'bg-danger-soft text-danger border-danger/15',
  violet: 'bg-violet-soft text-violet border-violet/15',
}

const toneByValue: Record<string, Tone> = {
  pending: 'gray',
  'in progress': 'blue',
  'in review': 'violet',
  completed: 'green',
  'on hold': 'amber',
  cancelled: 'red',
  scheduled: 'blue',
  low: 'gray',
  medium: 'blue',
  high: 'amber',
  critical: 'red',
  active: 'green',
  inactive: 'gray',
  available: 'green',
  busy: 'red',
  away: 'amber',
  offline: 'gray',
}

/** Status/priority pill. The tone is inferred from the label unless given. */
export function Badge({ children, tone, className }: { children?: string | null; tone?: Tone; className?: string }) {
  if (!children) return null
  const t = tone ?? toneByValue[children.toLowerCase().replace(/_/g, ' ')] ?? 'gray'
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] leading-4 font-medium whitespace-nowrap',
        tones[t],
        className,
      )}
    >
      {children}
    </span>
  )
}

const avatarColors = ['bg-primary', 'bg-success', 'bg-violet', 'bg-warning', 'bg-primary-dark', 'bg-danger']
const avatarSizes = { xs: 'size-6 text-[10px]', sm: 'size-8 text-xs', md: 'size-10 text-sm', lg: 'size-20 text-2xl' }

interface AvatarProps {
  name?: string | null
  src?: string | null
  size?: keyof typeof avatarSizes
  className?: string
}

export function Avatar({ name, src, size = 'sm', className }: AvatarProps) {
  const color = avatarColors[[...(name ?? '')].reduce((a, c) => a + c.charCodeAt(0), 0) % avatarColors.length]
  // Fall back to initials when the photo can't be loaded.
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const showImage = !!src && failedSrc !== src
  return (
    <span
      title={name ?? undefined}
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold text-white ring-2 ring-white',
        avatarSizes[size],
        showImage ? 'bg-surface' : color,
        className,
      )}
    >
      {showImage ? <img src={src} alt="" loading="lazy" onError={() => setFailedSrc(src)} className="size-full object-cover" /> : initials(name)}
    </span>
  )
}

export function AvatarStack({ people, max = 4 }: { people: { id: number; name: string; avatar_url?: string | null }[]; max?: number }) {
  if (!people.length) return null
  return (
    <div className="flex -space-x-2">
      {people.slice(0, max).map((p) => (
        <Avatar key={p.id} name={p.name} src={p.avatar_url} size="xs" />
      ))}
      {people.length > max && (
        <span className="inline-flex size-6 items-center justify-center rounded-full bg-surface text-[10px] font-semibold text-body ring-2 ring-white">
          +{people.length - max}
        </span>
      )}
    </div>
  )
}

export function ProgressBar({ value, className }: { value: number; className?: string }) {
  const v = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0))
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(v)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn('h-1.5 w-full overflow-hidden rounded-full bg-surface', className)}
    >
      <div className={cn('h-full rounded-full', v >= 100 ? 'bg-success' : 'bg-primary')} style={{ width: `${v}%` }} />
    </div>
  )
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('size-5 animate-spin text-primary', className)} aria-label="Loading" />
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-sm text-body">
      <Spinner />
      {label}
    </div>
  )
}

interface EmptyProps {
  icon?: LucideIcon
  title: string
  message?: string
  action?: ReactNode
  compact?: boolean
}

export function EmptyState({ icon: Icon = Inbox, title, message, action, compact }: EmptyProps) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 text-center', compact ? 'py-8' : 'py-16')}>
      <span className="mb-3 flex size-11 items-center justify-center rounded-full bg-surface text-muted">
        <Icon className="size-5" />
      </span>
      <p className="text-sm font-semibold text-ink">{title}</p>
      {message && <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-body">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <EmptyState
      icon={AlertTriangle}
      title="Couldn't load this"
      message={getErrorMessage(error)}
      action={
        onRetry && (
          <Button variant="outline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        )
      }
    />
  )
}

interface QueryLike<T> {
  data: T | undefined
  isPending: boolean
  isError: boolean
  error: unknown
  refetch: () => unknown
}

/** Renders loading / error / empty / content for a query in one place. */
export function QueryState<T>({
  query,
  isEmpty,
  empty,
  children,
}: {
  query: QueryLike<T>
  isEmpty?: (data: T) => boolean
  empty?: ReactNode
  children: (data: T) => ReactNode
}) {
  if (query.isPending) return <LoadingState />
  if (query.isError || query.data === undefined) return <ErrorState error={query.error} onRetry={query.refetch} />
  if (isEmpty?.(query.data)) return <>{empty}</>
  return <>{children(query.data)}</>
}

export function SearchInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { 'aria-label': string }) {
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden />
      <input
        type="search"
        className="h-9 w-full rounded-full border border-line bg-white pr-3 pl-9 text-[13px] text-ink outline-none placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/10"
        {...rest}
      />
    </div>
  )
}

export function Pagination({ meta, onPage }: { meta: Meta | null; onPage: (page: number) => void }) {
  if (!meta || meta.last_page <= 1) return null
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-[13px] text-body">
      <span>
        Page {meta.current_page} of {meta.last_page} · {meta.total} total
      </span>
      <div className="flex gap-1.5">
        <Button
          variant="outline"
          size="icon"
          aria-label="Previous page"
          disabled={meta.current_page <= 1}
          onClick={() => onPage(meta.current_page - 1)}
        >
          <ChevronLeft className="size-4" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label="Next page"
          disabled={meta.current_page >= meta.last_page}
          onClick={() => onPage(meta.current_page + 1)}
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  )
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div role="tablist" className="scrollbar-thin mb-5 flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={cn(
            '-mb-px border-b-2 px-3.5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors',
            value === t.value ? 'border-primary text-primary' : 'border-transparent text-body hover:text-ink',
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}

/** Table shell: horizontal scroll on small screens, consistent header/cell styles. */
export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="scrollbar-thin overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="border-b border-line text-xs text-body">
            {head.map((h, i) => (
              <th key={i} className="px-5 py-3 font-medium whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line [&_td]:px-5 [&_td]:py-3 [&_tr:hover]:bg-surface/60">{children}</tbody>
      </table>
    </div>
  )
}
