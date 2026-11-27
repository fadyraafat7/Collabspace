import { ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom'
import { LoadingState } from '@/components/ui/Misc'
import { useAuth } from '@/context/AuthContext'

/** Shell for signed-out screens; signed-in users are sent on to the app. */
export function AuthLayout() {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <FullPageLoader />
  if (user) return <Navigate to={(location.state as { from?: string } | null)?.from ?? '/dashboard'} replace />

  return (
    <div className="relative flex min-h-svh flex-col bg-surface">
      <header className="absolute inset-x-0 top-0 z-10 flex h-[58px] items-center justify-between px-5 sm:px-6">
        <Link to="/login" className="text-lg font-medium tracking-tight text-ink md:text-xl">
          Collabspace
        </Link>
        <button
          type="button"
          aria-label="Language: English"
          className="inline-flex h-6 items-center gap-1 rounded-full border border-muted/60 px-2 text-xs text-body hover:bg-white md:text-sm"
        >
          English
          <ChevronDown className="size-2.5" aria-hidden />
        </button>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-20">
        <Outlet />
      </main>
    </div>
  )
}

interface AuthCardProps {
  title: string
  subtitle: string
  children: ReactNode
  footer?: ReactNode
}

export function AuthCard({ title, subtitle, children, footer }: AuthCardProps) {
  return (
    <section className="w-full max-w-[640px] rounded-[14px] bg-white p-6 shadow-lg sm:p-10">
      <header className="mb-6 text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-ink md:text-[31px] md:leading-9">{title}</h1>
        <p className="mt-3 text-sm text-body md:text-base">{subtitle}</p>
      </header>
      {children}
      {footer && <p className="mt-7 text-center text-sm text-body">{footer}</p>}
    </section>
  )
}

export function FullPageLoader() {
  return (
    <div className="flex min-h-svh items-center justify-center bg-surface">
      <LoadingState label="Loading CollabSpace…" />
    </div>
  )
}
