import { zodResolver } from '@hookform/resolvers/zod'
import { LockKeyhole, Mail, User } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/Button'
import { FloatingInput } from '@/components/ui/Form'
import { useAuth } from '@/context/AuthContext'
import { AuthCard } from '@/layouts/AuthLayout'
import { getErrorMessage, getFieldErrors } from '@/lib/api'
import { useDocumentTitle } from '@/lib/hooks'
import { authApi } from '@/lib/services'
import { GoogleButton } from '@/pages/auth/GoogleButton'

// eslint-disable-next-line react-refresh/only-export-components
export const passwordRule = z.string().min(8, 'Use at least 8 characters')

const schema = z
  .object({
    name: z.string().trim().min(2, 'Enter your full name'),
    email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
    password: passwordRule,
    password_confirmation: z.string().min(1, 'Confirm your password'),
  })
  .refine((v) => v.password === v.password_confirmation, {
    path: ['password_confirmation'],
    message: "Passwords don't match",
  })
type Values = z.infer<typeof schema>

export function RegisterPage() {
  useDocumentTitle('Sign Up')
  const { signIn } = useAuth()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) })

  const onSubmit = handleSubmit(async (values) => {
    try {
      signIn(await authApi.register(values), true)
      toast.success('Welcome to CollabSpace!')
    } catch (error) {
      const fields = Object.entries(getFieldErrors(error))
      if (!fields.length) toast.error(getErrorMessage(error))
      for (const [field, message] of fields) {
        if (field in values) setError(field as keyof Values, { message })
        else toast.error(message)
      }
    }
  })

  return (
    <AuthCard
      title="Sign Up"
      subtitle="Connect with every application!"
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-primary hover:underline">
            Sign In
          </Link>
        </>
      }
    >
      <GoogleButton />
      <form onSubmit={onSubmit} noValidate className="space-y-6">
        <FloatingInput
          label="Full Name"
          icon={User}
          placeholder="Full Name"
          autoComplete="name"
          error={errors.name?.message}
          {...register('name')}
        />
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
          Sign up
        </Button>
      </form>
    </AuthCard>
  )
}
