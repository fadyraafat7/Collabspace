import { zodResolver } from '@hookform/resolvers/zod'
import { LockKeyhole, Mail } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { z } from 'zod'
import { Button } from '@/components/ui/Button'
import { FloatingInput } from '@/components/ui/Form'
import { useAuth } from '@/context/AuthContext'
import { AuthCard } from '@/layouts/AuthLayout'
import { getErrorMessage, getFieldErrors } from '@/lib/api'
import { useDocumentTitle } from '@/lib/hooks'
import { authApi } from '@/lib/services'
import { GoogleButton } from '@/pages/auth/GoogleButton'

const schema = z.object({
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
  remember: z.boolean(),
})
type Values = z.infer<typeof schema>

export function LoginPage() {
  useDocumentTitle('Sign In')
  const { signIn } = useAuth()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '', remember: false } })

  const onSubmit = handleSubmit(async (values) => {
    try {
      signIn(await authApi.login(values), values.remember)
    } catch (error) {
      const fields = getFieldErrors(error)
      if (fields.email || fields.password) {
        if (fields.email) setError('email', { message: fields.email })
        if (fields.password) setError('password', { message: fields.password })
      } else {
        setError('root', { message: getErrorMessage(error) })
      }
    }
  })

  return (
    <AuthCard
      title="Sign In"
      subtitle="Welcome back, you've been missed!"
      footer={
        <>
          Don't have an account yet?{' '}
          <Link to="/register" className="font-semibold text-primary hover:underline">
            Sign Up
          </Link>
        </>
      }
    >
      <GoogleButton />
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
        <FloatingInput
          label="Password"
          icon={LockKeyhole}
          type="password"
          placeholder="Password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <div className="flex items-center justify-between gap-3 text-sm">
          <label className="flex cursor-pointer items-center gap-2 text-body">
            <input type="checkbox" className="size-4 accent-primary" {...register('remember')} />
            Remember Me
          </label>
          <Link to="/forgot-password" className="font-semibold text-primary hover:underline">
            Forget Password?
          </Link>
        </div>
        {errors.root && (
          <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-[13px] text-danger">
            {errors.root.message}
          </p>
        )}
        <Button type="submit" loading={isSubmitting} className="w-full">
          Log in
        </Button>
      </form>
    </AuthCard>
  )
}
