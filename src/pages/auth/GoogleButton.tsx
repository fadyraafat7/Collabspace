import { useState } from 'react'
import { toast } from 'sonner'
import { Spinner } from '@/components/ui/Misc'
import { getErrorMessage } from '@/lib/api'
import { authApi } from '@/lib/services'

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.300-2.100 3.500-5.200 3.500-8.800z" />
      <path fill="#34A853" d="M12 24c3.200 0 6-1.100 8-2.900l-3.900-3c-1.100.7-2.500 1.200-4.100 1.200-3.100 0-5.800-2.100-6.700-5H1.300v3.100A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.300 14.300a7.200 7.200 0 0 1 0-4.600V6.600H1.300a12 12 0 0 0 0 10.800l4-3.100z" />
      <path fill="#EA4335" d="M12 4.800c1.800 0 3.300.6 4.600 1.800l3.400-3.400A12 12 0 0 0 1.300 6.600l4 3.100c.9-2.900 3.600-4.900 6.700-4.900z" />
    </svg>
  )
}

/** Starts the backend's OAuth flow; the provider redirects back to /auth/callback. */
export function GoogleButton() {
  const [loading, setLoading] = useState(false)

  const start = async () => {
    setLoading(true)
    try {
      const { authorization_url } = await authApi.socialRedirect('google')
      window.location.assign(authorization_url)
    } catch (error) {
      toast.error(getErrorMessage(error, 'Google sign-in is unavailable right now.'))
      setLoading(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={start}
        disabled={loading}
        className="flex h-10 w-full items-center justify-center gap-2.5 rounded-[5px] border border-line text-sm text-body transition-colors hover:bg-surface hover:text-ink disabled:opacity-60 md:text-base"
      >
        {loading ? <Spinner className="size-4" /> : <GoogleIcon />}
        Sign With Google
      </button>
      <div className="my-4 flex items-center gap-3 text-[10px] text-body">
        <span aria-hidden className="h-px flex-1 bg-line" />
        <span>OR</span>
        <span aria-hidden className="h-px flex-1 bg-line" />
      </div>
    </>
  )
}
