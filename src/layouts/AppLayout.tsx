import { useQuery } from '@tanstack/react-query'
import { Bell, ChevronDown, LogOut, Menu, Search, UserRound, X } from 'lucide-react'
import { Suspense, useEffect, useRef, useState, type FormEvent, type RefObject } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Avatar, LoadingState } from '@/components/ui/Misc'
import { useAuth } from '@/context/AuthContext'
import { FullPageLoader } from '@/layouts/AuthLayout'
import { notificationsApi } from '@/lib/services'
import { cn, isAdmin, roleNames } from '@/lib/utils'

interface NavItem {
  to: string
  label: string
  adminOnly?: boolean
}

const PRIMARY: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/projects', label: 'Projects' },
  { to: '/tasks', label: 'Tasks' },
  { to: '/chats', label: 'Chats' },
  { to: '/meetings', label: 'Meetings' },
  { to: '/reports', label: 'Reports' },
]

const MORE: NavItem[] = [
  { to: '/teams', label: 'Teams' },
  { to: '/files', label: 'Files' },
  { to: '/assistant', label: 'AI Assistant' },
  { to: '/activity', label: 'Activity' },
  { to: '/users', label: 'Users', adminOnly: true },
  { to: '/admin', label: 'Administration', adminOnly: true },
]

/** Closes a popover on outside click or Escape. */
function useDismiss(ref: RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && close()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [ref, open, close])
}

const pill = (active: boolean) =>
  cn(
    'flex h-8 items-center gap-1 rounded-full px-4 text-[13px] whitespace-nowrap transition-colors',
    active ? 'bg-primary font-medium text-white' : 'text-ink hover:bg-white',
  )

function MoreMenu({ items }: { items: NavItem[] }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const { pathname } = useLocation()
  const active = items.some((i) => pathname.startsWith(i.to))
  useDismiss(ref, open, () => setOpen(false))
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open} className={pill(active)}>
        More <ChevronDown className="size-3.5" aria-hidden />
      </button>
      {open && (
        <div role="menu" className="animate-pop-in absolute left-0 z-30 mt-2 w-44 rounded-xl border border-line bg-white p-1.5 shadow-pop">
          {items.map((i) => (
            <NavLink
              key={i.to}
              to={i.to}
              role="menuitem"
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                cn('block rounded-lg px-3 py-2 text-sm hover:bg-surface', isActive ? 'font-medium text-primary' : 'text-ink')
              }
            >
              {i.label}
            </NavLink>
          ))}
        </div>
      )}
    </div>
  )
}

function UserMenu() {
  const { user, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useDismiss(ref, open, () => setOpen(false))

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex items-center gap-2.5 rounded-full py-1 pr-1 pl-2 hover:bg-surface"
      >
        <span className="hidden max-w-40 text-right leading-tight md:block">
          <span className="block truncate text-xs font-semibold text-ink">{user?.name}</span>
          <span className="block truncate text-[11px] text-body">{user?.job_title || roleNames(user)[0] || 'Member'}</span>
        </span>
        <Avatar name={user?.name} src={user?.avatar_url} />
      </button>
      {open && (
        <div role="menu" className="animate-pop-in absolute right-0 z-30 mt-2 w-56 rounded-xl border border-line bg-white p-1.5 shadow-pop">
          <div className="border-b border-line px-3 pt-1.5 pb-2.5">
            <p className="truncate text-sm font-semibold text-ink">{user?.name}</p>
            <p className="truncate text-xs text-body">{user?.email}</p>
          </div>
          <Link
            role="menuitem"
            to="/profile"
            onClick={() => setOpen(false)}
            className="mt-1.5 flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-ink hover:bg-surface"
          >
            <UserRound className="size-4 text-body" /> Profile & settings
          </Link>
          <button
            role="menuitem"
            onClick={signOut}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-danger hover:bg-danger-soft"
          >
            <LogOut className="size-4" /> Log out
          </button>
        </div>
      )}
    </div>
  )
}

function SearchBox({ className, onDone }: { className?: string; onDone?: () => void }) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const onSearch = (e: FormEvent) => {
    e.preventDefault()
    if (!q.trim()) return
    navigate(`/search?q=${encodeURIComponent(q.trim())}`)
    onDone?.()
  }
  return (
    <form onSubmit={onSearch} role="search" className={cn('relative', className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink" aria-hidden />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search"
        aria-label="Search"
        className="h-9 w-full rounded-full border border-transparent bg-surface pr-3 pl-9 text-[13px] text-ink outline-none placeholder:text-ink focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/10"
      />
    </form>
  )
}

/** Authenticated shell: top navigation bar and the routed page. */
export function AppLayout() {
  const { user, loading } = useAuth()
  const location = useLocation()
  const [drawer, setDrawer] = useState(false)
  const unread = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: notificationsApi.unreadCount,
    refetchInterval: 60_000,
    enabled: !!user,
  })

  if (loading) return <FullPageLoader />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />

  const count = unread.data?.unread_count ?? 0
  const more = MORE.filter((i) => !i.adminOnly || isAdmin(user))

  return (
    <div className="min-h-svh bg-surface">
      <header className="sticky top-0 z-20 border-b border-line bg-white shadow-card">
        <div className="mx-auto flex h-16 w-full max-w-[1320px] items-center gap-4 px-4 sm:px-6">
          <button
            onClick={() => setDrawer(true)}
            aria-label="Open menu"
            className="flex size-9 items-center justify-center rounded-lg text-ink hover:bg-surface lg:hidden"
          >
            <Menu className="size-5" />
          </button>
          <Link to="/dashboard" className="text-xl font-medium tracking-tight text-ink">
            Collabspace
          </Link>

          <nav aria-label="Main" className="ml-2 hidden items-center rounded-full bg-surface p-1 lg:flex">
            {PRIMARY.map((i) => (
              <NavLink key={i.to} to={i.to} className={({ isActive }) => pill(isActive)}>
                {i.label}
              </NavLink>
            ))}
            <MoreMenu items={more} />
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <SearchBox className="hidden w-44 sm:block xl:w-48" />
            <Link
              to="/notifications"
              aria-label={count ? `Notifications, ${count} unread` : 'Notifications'}
              className="relative flex size-10 items-center justify-center rounded-full text-ink hover:bg-surface"
            >
              <Bell className="size-5" />
              {count > 0 && <span className="absolute top-2 right-2.5 size-2 rounded-full bg-danger ring-2 ring-white" />}
            </Link>
            <UserMenu />
          </div>
        </div>
      </header>

      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="animate-fade-in absolute inset-0 bg-primary-dark/45" onClick={() => setDrawer(false)} aria-hidden />
          <aside className="relative flex h-full w-64 flex-col bg-white shadow-pop">
            <div className="flex h-16 items-center justify-between px-5">
              <span className="text-xl font-medium tracking-tight text-ink">Collabspace</span>
              <button
                onClick={() => setDrawer(false)}
                aria-label="Close menu"
                className="flex size-8 items-center justify-center rounded-full text-body hover:bg-surface"
              >
                <X className="size-4" />
              </button>
            </div>
            <SearchBox className="mx-4 mb-3 sm:hidden" onDone={() => setDrawer(false)} />
            <nav aria-label="Main" className="scrollbar-thin flex-1 space-y-0.5 overflow-y-auto px-3 pb-4">
              {[...PRIMARY, ...more].map((i) => (
                <NavLink
                  key={i.to}
                  to={i.to}
                  onClick={() => setDrawer(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex h-10 items-center rounded-full px-4 text-sm transition-colors',
                      isActive ? 'bg-primary font-medium text-white' : 'text-ink hover:bg-surface',
                    )
                  }
                >
                  {i.label}
                </NavLink>
              ))}
            </nav>
          </aside>
        </div>
      )}

      <main className="mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-6">
        {/* Lazy routes suspend here so the shell stays on screen. */}
        <Suspense fallback={<LoadingState />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  )
}
