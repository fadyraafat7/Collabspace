import { clsx, type ClassValue } from 'clsx'
import { TASK_STATUSES, type Task, type TaskStatus, type User } from '@/types'

export const cn = (...inputs: ClassValue[]) => clsx(inputs)

export const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

function parseDate(value?: string | null): Date | null {
  if (!value) return null
  // Date-only strings are parsed as local time so the day never shifts.
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value.replace(' ', 'T'))
  return Number.isNaN(d.getTime()) ? null : d
}

export function formatDate(value?: string | null, withTime = false): string {
  const d = parseDate(value)
  if (!d) return value || '—'
  return d.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  })
}

export function formatTime(value?: string | null): string {
  if (!value) return ''
  const m = /^(\d{1,2}):(\d{2})/.exec(value)
  if (!m) return parseDate(value)?.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) ?? value
  const d = new Date()
  d.setHours(Number(m[1]), Number(m[2]), 0, 0)
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

export function timeAgo(value?: string | null): string {
  const d = parseDate(value)
  if (!d) return value || ''
  const s = Math.round((Date.now() - d.getTime()) / 1000)
  if (s < 0) return formatDate(value, true)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  if (s < 604800) return `${Math.floor(s / 86400)}d ago`
  return formatDate(value)
}

/** Value for <input type="date"> from any API date string. */
export function toDateInput(value?: string | null): string {
  if (!value) return ''
  const m = /^\d{4}-\d{2}-\d{2}/.exec(value)
  if (m) return m[0]
  const d = parseDate(value)
  return d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : ''
}

export const toTimeInput = (value?: string | null) => /^(\d{2}:\d{2})/.exec(value ?? '')?.[1] ?? ''

export function initials(name?: string | null): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

export function humanize(key: string): string {
  const s = key.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim()
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function num(v: unknown, fallback = 0): number {
  const n = typeof v === 'string' ? Number(v) : v
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback
}

/** Roles arrive either as strings or as `{ name }` objects. */
export function roleNames(user?: Pick<User, 'roles'> | null): string[] {
  return (user?.roles ?? [])
    .map((r) => (typeof r === 'string' ? r : isObj(r) && typeof r.name === 'string' ? r.name : ''))
    .filter(Boolean)
}

export const isAdmin = (user?: User | null) => roleNames(user).includes('Administrator')
export const isManager = (user?: User | null) =>
  roleNames(user).some((r) => r === 'Administrator' || r === 'Project Manager')

/** Render any loosely-typed API value (string, or object with a text-ish field) as text. */
export function textOf(v: unknown): string {
  if (v == null) return ''
  if (typeof v === 'string' || typeof v === 'number') return String(v)
  if (isObj(v)) {
    for (const k of ['title', 'name', 'task', 'description', 'text', 'label', 'message', 'action', 'item']) {
      if (typeof v[k] === 'string' && v[k]) return v[k] as string
    }
    return Object.values(v)
      .filter((x) => typeof x === 'string' || typeof x === 'number')
      .join(' · ')
  }
  return ''
}

const statusKey = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z]/g, '')
export const toTaskStatus = (s: unknown): TaskStatus | undefined =>
  TASK_STATUSES.find((x) => statusKey(x) === statusKey(s))

export type Board = Record<TaskStatus, Task[]>

/**
 * The kanban endpoint's shape isn't documented, so accept the plausible ones:
 * a flat task list, `{ status: Task[] }`, or `[{ status|name, tasks: Task[] }]`.
 */
export function normalizeKanban(data: unknown): Board {
  const board: Board = { Pending: [], 'In Progress': [], 'In Review': [], Completed: [] }
  const seen = new Set<number>()
  const add = (raw: Record<string, unknown>, hint?: unknown) => {
    const status = toTaskStatus(raw.status) ?? toTaskStatus(raw.status_label) ?? toTaskStatus(hint)
    if (!status || typeof raw.id !== 'number' || seen.has(raw.id)) return
    seen.add(raw.id)
    board[status].push({ ...(raw as unknown as Task), status })
  }
  const visit = (v: unknown, hint?: unknown, depth = 0) => {
    if (depth > 4) return
    if (Array.isArray(v)) {
      for (const x of v) {
        if (!isObj(x)) continue
        if (Array.isArray(x.tasks)) visit(x.tasks, x.status ?? x.name ?? x.key ?? x.title ?? hint, depth + 1)
        else add(x, hint)
      }
    } else if (isObj(v)) {
      for (const [k, val] of Object.entries(v)) {
        if (Array.isArray(val)) visit(val, toTaskStatus(k) ? k : hint, depth + 1)
        else if (isObj(val)) visit(val.tasks ?? val.items ?? val, toTaskStatus(k) ? k : hint, depth + 1)
      }
    }
  }
  visit(data)
  return board
}
