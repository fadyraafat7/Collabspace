import { useQuery } from '@tanstack/react-query'
import { Camera, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ActivityList } from '@/components/ActivityList'
import { Button } from '@/components/ui/Button'
import { Input, Select, Textarea } from '@/components/ui/Form'
import { Avatar, Badge, Card, CardHeader, PageHeader, QueryState, Tabs } from '@/components/ui/Misc'
import { useAuth } from '@/context/AuthContext'
import { useDocumentTitle, useMut } from '@/lib/hooks'
import { authApi } from '@/lib/services'
import { humanize, roleNames } from '@/lib/utils'
import { AVAILABILITY, type Profile, type User } from '@/types'

type Tab = 'profile' | 'security'

function ProfileForm({ user }: { user: User }) {
  const { setUser } = useAuth()
  const fileRef = useRef<HTMLInputElement>(null)
  const [avatar, setAvatar] = useState<File | null>(null)
  const [form, setForm] = useState({
    name: user.name,
    email: user.email,
    job_title: user.job_title ?? '',
    phone: user.phone ?? '',
    years_of_experience: String(user.years_of_experience ?? ''),
    available_status: user.available_status ?? 'available',
    about: user.about ?? '',
  })
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }))

  const preview = useMemo(() => (avatar ? URL.createObjectURL(avatar) : null), [avatar])
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])

  const invalidate = [['me']]
  const save = useMut(
    () => {
      const body = new FormData()
      Object.entries(form).forEach(([k, v]) => body.append(k, v))
      if (avatar) body.append('avatar', avatar)
      return authApi.updateProfile(body)
    },
    {
      invalidate,
      success: 'Profile updated',
      silent: true,
      onSuccess: (updated) => {
        if (updated) setUser(updated)
        setAvatar(null)
      },
    },
  )
  const removeAvatar = useMut(() => authApi.removeAvatar(), {
    invalidate,
    success: 'Photo removed',
    onSuccess: (updated) => updated && setUser(updated),
  })
  const err = save.fieldErrors
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    save.mutate()
  }

  return (
    <Card className="p-5 sm:p-6">
      <form onSubmit={onSubmit}>
        <div className="mb-6 flex items-center gap-4">
          <Avatar name={user.name} src={preview ?? user.avatar_url} size="lg" />
          <div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
                <Camera className="size-4" /> Change photo
              </Button>
              {user.avatar_url && !avatar && (
                <Button variant="ghost" size="sm" className="hover:text-danger" onClick={() => removeAvatar.mutate()} loading={removeAvatar.isPending}>
                  <Trash2 className="size-4" /> Remove
                </Button>
              )}
            </div>
            <p className="mt-1.5 text-xs text-body">{err.avatar ? <span className="text-danger">{err.avatar}</span> : 'JPG or PNG. Saved when you update your profile.'}</p>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => setAvatar(e.target.files?.[0] ?? null)} />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Full name" required value={form.name} onChange={set('name')} error={err.name ?? err.full_name} />
          <Input label="Email" type="email" required value={form.email} onChange={set('email')} error={err.email} />
          <Input label="Job title" value={form.job_title} onChange={set('job_title')} error={err.job_title} />
          <Input label="Phone" type="tel" value={form.phone} onChange={set('phone')} error={err.phone} />
          <Input label="Years of experience" type="number" min={0} value={form.years_of_experience} onChange={set('years_of_experience')} error={err.years_of_experience} />
          <Select label="Availability" value={form.available_status} onChange={set('available_status')} error={err.available_status}>
            {AVAILABILITY.map((a) => (
              <option key={a} value={a}>
                {humanize(a)}
              </option>
            ))}
          </Select>
          <Textarea label="About" value={form.about} onChange={set('about')} error={err.about} wrapperClassName="sm:col-span-2" placeholder="A short bio for your teammates." />
        </div>
        <div className="mt-6 flex justify-end">
          <Button type="submit" loading={save.isPending}>
            Update profile
          </Button>
        </div>
      </form>
    </Card>
  )
}

function PasswordForm() {
  const empty = { current_password: '', password: '', password_confirmation: '' }
  const [form, setForm] = useState(empty)
  const [mismatch, setMismatch] = useState('')
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }))
  const save = useMut(() => authApi.changePassword(form), {
    success: 'Password changed',
    silent: true,
    onSuccess: () => setForm(empty),
  })
  const err = save.fieldErrors
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (form.password !== form.password_confirmation) return setMismatch("Passwords don't match")
    setMismatch('')
    save.mutate()
  }
  return (
    <Card className="max-w-xl p-5 sm:p-6">
      <h2 className="text-[15px] font-semibold">Change password</h2>
      <p className="mt-1 mb-5 text-[13px] text-body">Use at least 8 characters. You'll stay signed in on this device.</p>
      <form onSubmit={onSubmit} className="space-y-4">
        <Input label="Current password" type="password" required autoComplete="current-password" value={form.current_password} onChange={set('current_password')} error={err.current_password} />
        <Input label="New password" type="password" required minLength={8} autoComplete="new-password" value={form.password} onChange={set('password')} error={err.password} />
        <Input label="Confirm new password" type="password" required autoComplete="new-password" value={form.password_confirmation} onChange={set('password_confirmation')} error={mismatch || err.password_confirmation} />
        <div className="flex justify-end pt-2">
          <Button type="submit" loading={save.isPending}>
            Change password
          </Button>
        </div>
      </form>
    </Card>
  )
}

function Sidebar({ profile }: { profile: Profile }) {
  const { user, stats } = profile
  return (
    <div className="space-y-5">
      <Card className="p-5 text-center">
        <Avatar name={user.name} src={user.avatar_url} size="lg" className="mx-auto" />
        <h2 className="mt-3 text-base font-semibold">{user.name}</h2>
        <p className="text-[13px] text-body">{user.job_title ?? user.email}</p>
        <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
          {roleNames(user).map((r) => (
            <Badge key={r} tone="blue">
              {r}
            </Badge>
          ))}
          <Badge>{user.available_status}</Badge>
        </div>
        {stats && (
          <dl className="mt-5 grid grid-cols-3 gap-2 border-t border-line pt-4">
            {[
              ['Done', stats.completed_tasks],
              ['Tasks', stats.total_tasks],
              ['Hours', stats.hours_worked],
            ].map(([label, value]) => (
              <div key={label}>
                <dd className="text-lg font-semibold tabular-nums">{value}</dd>
                <dt className="text-[11px] text-body">{label}</dt>
              </div>
            ))}
          </dl>
        )}
      </Card>
      {!!profile.projects?.length && (
        <Card>
          <CardHeader title="My projects" />
          <ul className="px-5 pb-4">
            {profile.projects.slice(0, 6).map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 py-1.5">
                <Link to={`/projects/${p.id}`} className="truncate text-sm text-ink hover:text-primary">
                  {p.name}
                </Link>
                <Badge>{p.status}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Card>
        <CardHeader title="Recent activity" />
        <div className="px-5 pb-4">
          <ActivityList items={(profile.recent_activities ?? []).slice(0, 5)} />
        </div>
      </Card>
    </div>
  )
}

export function ProfilePage() {
  useDocumentTitle('Profile')
  const [tab, setTab] = useState<Tab>('profile')
  const query = useQuery({ queryKey: ['me'], queryFn: authApi.me })
  return (
    <>
      <PageHeader title="Profile & settings" subtitle="Manage your personal details and account security." />
      <QueryState query={query}>
        {(profile) => (
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="min-w-0 lg:col-span-2">
              <Tabs
                value={tab}
                onChange={setTab}
                tabs={[
                  { value: 'profile', label: 'Profile' },
                  { value: 'security', label: 'Security' },
                ]}
              />
              {/* Keyed so the form re-seeds after a save refreshes the profile. */}
              {tab === 'profile' ? <ProfileForm key={profile.user.updated_at ?? profile.user.id} user={profile.user} /> : <PasswordForm />}
            </div>
            <Sidebar profile={profile} />
          </div>
        )}
      </QueryState>
    </>
  )
}
