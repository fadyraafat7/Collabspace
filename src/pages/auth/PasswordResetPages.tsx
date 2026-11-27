import { zodResolver } from '@hookform/resolvers/zod'
import { LockKeyhole, Mail } from 'lucide-react'
import { useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/Button'
import { FloatingInput } from '@/components/ui/Form'
import { AuthCard } from '@/layouts/AuthLayout'
import { getErrorMessage } from '@/lib/api'
import { useDocumentTitle } from '@/lib/hooks'
import { authApi } from '@/lib/services'
import { passwordRule } from '@/pages/auth/RegisterPage'

const backToSignIn = (
  <>
    Remember your password?{' '}
    <Link to="/login" className="font-semibold text-primary hover:underline">
      Sign In
    </Link>
  </>
)

const emailSchema = z.object({
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
})

export function ForgotPasswordPage() {
  useDocumentTitle('Forgot Password')
  const navigate = useNavigate()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof emailSchema>>({ resolver: zodResolver(emailSchema) })

  const onSubmit = handleSubmit(async ({ email }) => {
    try {
      const { expires_in_minutes } = await authApi.forgotPassword(email)
      toast.success('If that email has an account, a verification code is on its way.')
      navigate('/verify-code', { state: { email, expires: expires_in_minutes } })
    } catch (error) {
      setError('email', { message: getErrorMessage(error) })
    }
  })

  return (
    <AuthCard
      title="Forgot Password?"
      subtitle="We'll send you a verification code to reset your password."
      footer={backToSignIn}
    >
      <form onSubmit={onSubmit} noValidate className="space-y-6">
        <FloatingInput
          label="Email"
          icon={Mail}
          type="email"
          placeholder="Your Email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <Button type="submit" loading={isSubmitting} className="w-full">
          Send verification code
        </Button>
      </form>
    </AuthCard>
  )
}

const OTP_LENGTH = 6

export function VerifyCodePage() {
  useDocumentTitle('Verify Code')
  const navigate = useNavigate()
  const state = useLocation().state as { email?: string; expires?: number } | null
  const [digits, setDigits] = useState<string[]>(() => Array(OTP_LENGTH).fill(''))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<'verify' | 'resend' | null>(null)
  const inputs = useRef<(HTMLInputElement | null)[]>([])

  if (!state?.email) return <Navigate to="/forgot-password" replace />
  const email = state.email
  const otp = digits.join('')

  const setDigit = (i: number, value: string) => {
    const d = value.replace(/\D/g, '').slice(-1)
    setDigits((prev) => prev.map((x, idx) => (idx === i ? d : x)))
    setError('')
    if (d) inputs.current[i + 1]?.focus()
  }

  const onKeyDown = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[i]) inputs.current[i - 1]?.focus()
    if (e.key === 'ArrowLeft') inputs.current[i - 1]?.focus()
    if (e.key === 'ArrowRight') inputs.current[i + 1]?.focus()
  }

  const onPaste = (e: ClipboardEvent) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH)
    if (!pasted) return
    e.preventDefault()
    setDigits(Array.from({ length: OTP_LENGTH }, (_, i) => pasted[i] ?? ''))
    inputs.current[Math.min(pasted.length, OTP_LENGTH - 1)]?.focus()
  }

  const verify = async (e: FormEvent) => {
    e.preventDefault()
    if (otp.length < OTP_LENGTH) return setError(`Enter the ${OTP_LENGTH}-digit code from your email`)
    setBusy('verify')
    try {
      await authApi.verifyOtp(email, otp)
      navigate('/reset-password', { state: { email, otp } })
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const resend = async () => {
    setBusy('resend')
    try {
      await authApi.forgotPassword(email)
      toast.success('A new code has been sent.')
      setDigits(Array(OTP_LENGTH).fill(''))
      inputs.current[0]?.focus()
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <AuthCard
      title="Enter Verification Code"
      subtitle={`We sent a ${OTP_LENGTH}-digit code to ${email}${state.expires ? `. It expires in ${state.expires} minutes.` : '.'}`}
      footer={backToSignIn}
    >
      <form onSubmit={verify} noValidate>
        <div className="flex justify-center gap-2 sm:gap-3" onPaste={onPaste}>
          {digits.map((d, i) => (
            <input
              key={i}
              ref={(el) => {
                inputs.current[i] = el
              }}
              value={d}
              onChange={(e) => setDigit(i, e.target.value)}
              onKeyDown={(e) => onKeyDown(i, e)}
              inputMode="numeric"
              autoComplete={i === 0 ? 'one-time-code' : 'off'}
              autoFocus={i === 0}
              aria-label={`Digit ${i + 1}`}
              aria-invalid={!!error}
              className="size-11 rounded-[7px] border border-line text-center text-lg font-semibold text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 aria-invalid:border-danger sm:size-13"
            />
          ))}
        </div>
        {error && (
          <p role="alert" className="mt-3 text-center text-[13px] text-danger">
            {error}
          </p>
        )}
        <Button type="submit" loading={busy === 'verify'} className="mt-6 w-full">
          Verify code
        </Button>
        <p className="mt-4 text-center text-sm text-body">
          Didn't get it?{' '}
          <button
            type="button"
            onClick={resend}
            disabled={busy !== null}
            className="font-semibold text-primary hover:underline disabled:opacity-60"
          >
            {busy === 'resend' ? 'Sending…' : 'Resend code'}
          </button>
        </p>
      </form>
    </AuthCard>
  )
}

const resetSchema = z
  .object({
    password: passwordRule,
    password_confirmation: z.string().min(1, 'Confirm your password'),
  })
  .refine((v) => v.password === v.password_confirmation, {
    path: ['password_confirmation'],
    message: "Passwords don't match",
  })

export function ResetPasswordPage() {
  useDocumentTitle('Reset Password')
  const navigate = useNavigate()
  const state = useLocation().state as { email?: string; otp?: string } | null
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof resetSchema>>({ resolver: zodResolver(resetSchema) })

  if (!state?.email || !state.otp) return <Navigate to="/forgot-password" replace />
  const { email, otp } = state

  const onSubmit = handleSubmit(async (values) => {
    try {
      await authApi.resetPassword({ email, otp, ...values })
      toast.success('Password updated. Sign in with your new password.')
      navigate('/login', { replace: true })
    } catch (error) {
      setError('password', { message: getErrorMessage(error) })
    }
  })

  return (
    <AuthCard title="Reset Password" subtitle="Choose a new password for your account." footer={backToSignIn}>
      <form onSubmit={onSubmit} noValidate className="space-y-6">
        <FloatingInput
          label="New Password"
          icon={LockKeyhole}
          type="password"
          placeholder="New Password"
          autoComplete="new-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <FloatingInput
          label="Confirm Password"
          icon={LockKeyhole}
          type="password"
          placeholder="Confirm Password"
          autoComplete="new-password"
          error={errors.password_confirmation?.message}
          {...register('password_confirmation')}
        />
        <Button type="submit" loading={isSubmitting} className="w-full">
          Reset password
        </Button>
      </form>
    </AuthCard>
  )
}
