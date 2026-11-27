import { useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { FullPageLoader } from '@/layouts/AuthLayout'
import { api, getErrorMessage, tokenStore } from '@/lib/api'
import { authApi } from '@/lib/services'
import type { AuthPayload } from '@/types'

/**
 * Landing route for OAuth. Accepts either a ready `?token=` from the backend,
 * or the provider's `?code=` which is exchanged through the callback endpoint.
 */
export function SocialCallbackPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { signIn } = useAuth()
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    const provider = params.get('provider') ?? 'google'
    const token = params.get('token')

    const finish = async () => {
      if (token) {
        tokenStore.set(token, true)
        const profile = await authApi.me()
        signIn({ user: profile.user, token, token_type: 'Bearer' }, true)
      } else if (params.get('code')) {
        const res = await api.get(`/auth/social/${provider}/callback`, { params: Object.fromEntries(params) })
        signIn(res.data.data as AuthPayload, true)
      } else {
        throw new Error(params.get('error') ?? 'Sign-in was cancelled.')
      }
      navigate('/dashboard', { replace: true })
    }

    finish().catch((error) => {
      tokenStore.clear()
      toast.error(getErrorMessage(error, 'Social sign-in failed.'))
      navigate('/login', { replace: true })
    })
  }, [params, navigate, signIn])

  return <FullPageLoader />
}
