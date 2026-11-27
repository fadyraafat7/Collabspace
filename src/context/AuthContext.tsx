import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { setUnauthorizedHandler, tokenStore } from '@/lib/api'
import { authApi } from '@/lib/services'
import { isManager } from '@/lib/utils'
import type { AuthPayload, User } from '@/types'

interface AuthState {
  user: User | null
  /** True while the stored token is being validated on first load. */
  loading: boolean
  signIn: (payload: AuthPayload, remember: boolean) => void
  signOut: () => Promise<void>
  setUser: (user: User) => void
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(() => !!tokenStore.get())

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null)
      queryClient.clear()
    })
    return () => setUnauthorizedHandler(null)
  }, [queryClient])

  useEffect(() => {
    if (!tokenStore.get()) return
    let cancelled = false
    authApi
      .me()
      .then((profile) => !cancelled && setUser(profile.user))
      .catch(() => {
        // A 401 already cleared the token; on a network error keep it so a reload can retry.
      })
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [])

  const signIn = useCallback((payload: AuthPayload, remember: boolean) => {
    tokenStore.set(payload.token, remember)
    setUser(payload.user)
  }, [])

  const signOut = useCallback(async () => {
    try {
      await authApi.logout()
    } catch {
      // The local session ends regardless of whether the server call succeeded.
    }
    tokenStore.clear()
    setUser(null)
    queryClient.clear()
  }, [queryClient])

  const value = useMemo(() => ({ user, loading, signIn, signOut, setUser }), [user, loading, signIn, signOut])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

/** The API only lets administrators and project managers create, edit or delete workspace records. */
// eslint-disable-next-line react-refresh/only-export-components
export function useCanManage() {
  return isManager(useAuth().user)
}
