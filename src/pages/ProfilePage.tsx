import { useQuery } from '@tanstack/react-query'
import {
  BriefcaseBusiness,
  CalendarDays,
  Check,
  CircleCheck,
  Clock,
  File as FileIcon,
  FileText,
  FolderKanban,
  KeyRound,
  ListChecks,
  Mail,
  MessageSquare,
  Pencil,
  Settings,
  Sparkles,
  Trash2,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { FileCard } from '@/components/ProjectFiles'
import { Button } from '@/components/ui/Button'
import { Avatar, Card, EmptyState, Pagination, QueryState } from '@/components/ui/Misc'
import { useAuth } from '@/context/AuthContext'
import { getErrorMessage } from '@/lib/api'
import { useDocumentTitle, useMut } from '@/lib/hooks'
import { useProjectOptions } from '@/lib/options'
import { authApi, filesApi } from '@/lib/services'
import { cn, humanize, num, timeAgo } from '@/lib/utils'
import { AVAILABILITY, type Activity, type FileItem, type ID, type Profile, type Task, type User } from '@/types'

type Tab = 'overview' | 'tasks' | 'files'
const TABS: { value: Tab; label: string }[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'tasks', label: 'Tasks' },
  { value: 'files', label: 'Files' },
]

const joined = (v?: string | null) => (v ? `Joined ${new Date(v).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}` : '')

function StatCard({ label, value, icon: Icon, tint }: { label: string; value: ReactNode; icon: LucideIcon; tint: string }) {
  return (
    <Card className="flex min-w-52 flex-1 items-center justify-between gap-4 px-4 py-3">
      <div>
        <p className="text-[11px] whitespace-nowrap text-ink">{label}</p>
        <p className="mt-3 text-2xl font-semibold text-ink tabular-nums">{value}</p>
      </div>
      <span className={cn('flex size-12 shrink-0 items-center justify-center rounded-full', tint)}>
        <Icon className="size-5" aria-hidden />
      </span>
    </Card>
  )
}

function ProfileHeader({ profile, editing }: { profile: Profile; editing: boolean }) {
  const { user, stats } = profile
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-5">
      <div className="flex items-center gap-4">
        <span className="relative shrink-0">
          <Avatar name={user.name} src={user.avatar_url} size="lg" className="ring-0" />
          {!editing && (
            <Link
              to="?edit=1"
              aria-label="Edit profile"
              title="Edit profile"
              className="absolute -right-0.5 -bottom-0.5 flex size-6 items-center justify-center rounded-full bg-white text-primary shadow-card hover:bg-primary-soft"
            >
              <Settings className="size-3.5" />
            </Link>
          )}
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-[26px] font-bold tracking-tight text-ink">{user.name}</h1>
          {!editing && (
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-body">
              {user.job_title && <span>{user.job_title}</span>}
              {user.created_at && (
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="size-4" aria-hidden /> {joined(user.created_at)}
                </span>
              )}
            </p>
          )}
        </div>
      </div>
      {!editing && (
        <div className="flex w-full flex-wrap gap-4 sm:w-auto">
          <StatCard label="Completed Tasks" value={num(stats?.completed_tasks)} icon={BriefcaseBusiness} tint="bg-primary-soft text-primary" />
          <StatCard label="Hours Worked" value={Math.round(num(stats?.hours_worked))} icon={Clock} tint="bg-[#fcebf4] text-[#b4458a]" />
        </div>
      )}
    </div>
  )
}

const ACTIVITY_ICONS: Record<string, LucideIcon> = {
  task: ListChecks,
  project: FolderKanban,
  file: FileText,
  chat: MessageSquare,
  meeting: CalendarDays,
  ai: Sparkles,
  auth: KeyRound,
}

function Overview({ profile }: { profile: Profile }) {
  const activities: Activity[] = profile.recent_activities ?? []
  return (
    <div className="max-w-2xl space-y-8">
      <section>
        <h2 className="mb-2 text-xl font-medium text-ink">About</h2>
        <p className="text-sm leading-relaxed whitespace-pre-wrap text-ink">
          {profile.user.about || (
            <span className="text-body">
              Nothing here yet.{' '}
              <Link to="?edit=1" className="text-primary hover:underline">
                Add a short bio
              </Link>
            </span>
          )}
        </p>
      </section>
      <section>
        <h2 className="mb-3 text-xl font-medium text-ink">Recent Activities</h2>
        {activities.length === 0 ? (
          <p className="text-sm text-body">No activity yet.</p>
        ) : (
          <ul className="space-y-3">
            {activities.map((a) => {
              const Icon = ACTIVITY_ICONS[a.category] ?? FileIcon
              return (
                <li key={a.id} className="flex items-center gap-3 text-[13px]">
                  <Icon className="size-4 shrink-0 text-warning" aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-ink">{a.description || humanize(a.action)}</span>
                  <span className="shrink-0 text-[11px] text-body">{timeAgo(a.created_at)}</span>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}

/** Where a task stands, as a share of the four-step flow (not a time estimate). */
const STAGE: Record<string, number> = { Pending: 8, 'In Progress': 50, 'In Review': 80 }

function TaskColumn({ title, tasks, done }: { title: string; tasks: Task[]; done?: boolean }) {
  return (
    <section aria-label={title} className="overflow-hidden rounded-[14px] bg-white shadow-card">
      <header className={cn('flex items-center justify-between px-4 py-3.5', done ? 'bg-success-soft' : 'bg-[#e9e9ea]')}>
        <h2 className={cn('text-[15px] font-medium', done ? 'text-success' : 'text-ink')}>{title}</h2>
        <span className={cn('text-xs tabular-nums', done ? 'text-success' : 'text-ink')}>{tasks.length}</span>
      </header>
      <div className="flex justify-between px-4 pt-3 pb-1 text-[11px] text-ink">
        <span>Name</span>
        <span>{done ? 'Done' : 'Status'}</span>
      </div>
      {tasks.length === 0 ? (
        <p className="px-4 py-6 text-center text-xs text-body">{done ? 'Nothing finished yet.' : 'Nothing left to do.'}</p>
      ) : (
        <ul className="divide-y divide-line px-4 pb-2">
          {tasks.map((t) => (
            <li key={t.id} className="py-3">
              <div className="flex items-center justify-between gap-3">
                <p className="min-w-0 truncate text-[13px] text-ink" title={t.name}>
                  {t.name}
                </p>
                {done ? (
                  <CircleCheck className="size-4 shrink-0 text-success" aria-label="Completed" />
                ) : (
                  <span className="shrink-0 text-[11px] text-body">{t.status}</span>
                )}
              </div>
              <div className="mt-2 flex items-center gap-2">
                <div className="h-1 flex-1 overflow-hidden rounded-full bg-primary-soft" aria-hidden>
                  <div className={cn('h-full rounded-full', done ? 'bg-success' : 'bg-primary')} style={{ width: `${done ? 100 : (STAGE[t.status] ?? 8)}%` }} />
                </div>
                {t.project && (
                  <Link to={`/projects/${t.project.id}?tab=board`} className="max-w-32 shrink-0 truncate text-[10px] text-body hover:text-primary">
                    {t.project.name}
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function MyTasks() {
  const query = useQuery({ queryKey: ['tasks', 'mine', 'all'], queryFn: () => authApi.myTasks({ per_page: 100 }) })
  return (
    <QueryState query={query} isEmpty={(d) => d.items.length === 0} empty={<EmptyState icon={ListChecks} title="No tasks assigned to you" />}>
      {({ items }) => (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <TaskColumn title="To do" tasks={items.filter((t) => t.status !== 'Completed')} />
          <TaskColumn title="Done" tasks={items.filter((t) => t.status === 'Completed')} done />
        </div>
      )}
    </QueryState>
  )
}

function MyFiles() {
  const [page, setPage] = useState(1)
  const [downloading, setDownloading] = useState<ID | null>(null)
  const query = useQuery({ queryKey: ['files', 'mine', page], queryFn: () => authApi.myFiles({ page, per_page: 12 }), placeholderData: (prev) => prev })
  const download = async (f: FileItem) => {
    setDownloading(f.id)
    try {
      await filesApi.download(f)
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn't download the file."))
    } finally {
      setDownloading(null)
    }
  }
  return (
    <QueryState
      query={query}
      isEmpty={(d) => d.items.length === 0}
      empty={<EmptyState icon={FileIcon} title="No files yet" message="Files you upload to projects and tasks will show up here." />}
    >
      {({ items, meta }) => (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((f) => (
              <FileCard key={f.id} file={f} downloading={downloading === f.id} onDownload={() => download(f)} />
            ))}
          </div>
          {meta && meta.last_page > 1 && (
            <div className="mt-4 rounded-xl border border-line bg-white">
              <Pagination meta={meta} onPage={setPage} />
            </div>
          )}
        </>
      )}
    </QueryState>
  )
}

/* ------------------------------- Edit view ------------------------------- */

// ISO letters rather than flag emoji: Windows has no flag glyphs and shows bare letters anyway.
const COUNTRY_CODES = [
  { code: '+20', iso: 'EG', name: 'Egypt' },
  { code: '+966', iso: 'SA', name: 'Saudi Arabia' },
  { code: '+971', iso: 'AE', name: 'UAE' },
  { code: '+965', iso: 'KW', name: 'Kuwait' },
  { code: '+974', iso: 'QA', name: 'Qatar' },
  { code: '+973', iso: 'BH', name: 'Bahrain' },
  { code: '+968', iso: 'OM', name: 'Oman' },
  { code: '+962', iso: 'JO', name: 'Jordan' },
  { code: '+961', iso: 'LB', name: 'Lebanon' },
  { code: '+212', iso: 'MA', name: 'Morocco' },
  { code: '+216', iso: 'TN', name: 'Tunisia' },
  { code: '+213', iso: 'DZ', name: 'Algeria' },
  { code: '+90', iso: 'TR', name: 'Türkiye' },
  { code: '+44', iso: 'GB', name: 'United Kingdom' },
  { code: '+49', iso: 'DE', name: 'Germany' },
  { code: '+1', iso: 'US', name: 'United States' },
]

/** "+201010023757" → { code: "+20", number: "1010023757" }; unknown prefixes keep the full number. */
function splitPhone(phone?: string | null) {
  const raw = (phone ?? '').replace(/[\s-]/g, '')
  const match = COUNTRY_CODES.filter((c) => raw.startsWith(c.code)).sort((a, b) => b.code.length - a.code.length)[0]
  if (match) return { code: match.code, number: raw.slice(match.code.length) }
  return { code: '+20', number: raw.replace(/^\+/, '') }
}

const pill =
  'h-11 w-full rounded-full border border-line bg-white px-4 text-sm text-ink outline-none transition-colors placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/10 aria-invalid:border-danger'

function PillField({ label, icon: Icon, error, suffix, className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; icon?: LucideIcon; error?: string; suffix?: string }) {
  const id = rest.id ?? `f-${label.replace(/\W+/g, '-').toLowerCase()}`
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        {Icon && <Icon className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-body" aria-hidden />}
        <input id={id} aria-invalid={!!error} className={cn(pill, Icon && 'pl-10', suffix && 'pr-16')} {...rest} />
        {suffix && <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-sm text-body">{suffix}</span>}
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

function Section({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
      <div>
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        <p className="mt-1 text-xs leading-relaxed text-body">{hint}</p>
      </div>
      <Card className="rounded-[20px] p-5">{children}</Card>
    </div>
  )
}

function EditProfile({ user, onDone }: { user: User; onDone: () => void }) {
  const { setUser } = useAuth()
  const projects = useProjectOptions()
  const fileRef = useRef<HTMLInputElement>(null)
  const [avatar, setAvatar] = useState<File | null>(null)
  const phone = splitPhone(user.phone)
  const [form, setForm] = useState({
    name: user.name,
    email: user.email,
    phone_code: phone.code,
    phone: phone.number,
    available_status: user.available_status ?? 'available',
    job_title: user.job_title ?? '',
    years_of_experience: String(user.years_of_experience ?? ''),
    current_project_id: String(user.current_project_id ?? user.current_project?.id ?? ''),
    about: user.about ?? '',
  })
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const preview = useMemo(() => (avatar ? URL.createObjectURL(avatar) : null), [avatar])
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])

  const save = useMut(
    () => {
      const body = new FormData()
      const digits = form.phone.replace(/\D/g, '').replace(/^0+/, '')
      body.append('name', form.name)
      body.append('email', form.email)
      body.append('phone', digits ? `${form.phone_code}${digits}` : '')
      body.append('available_status', form.available_status)
      body.append('job_title', form.job_title)
      body.append('years_of_experience', form.years_of_experience)
      body.append('current_project_id', form.current_project_id)
      body.append('about', form.about)
      if (avatar) body.append('avatar', avatar)
      return authApi.updateProfile(body)
    },
    {
      invalidate: [['me']],
      success: 'Profile saved',
      silent: true,
      onSuccess: (updated) => {
        if (updated) setUser(updated)
        onDone()
      },
    },
  )
  const removeAvatar = useMut(() => authApi.removeAvatar(), {
    invalidate: [['me']],
    success: 'Photo removed',
    onSuccess: (updated) => updated && setUser(updated),
  })
  const err = save.fieldErrors
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    save.mutate()
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="mb-8 flex flex-wrap items-center gap-4">
        <span className="relative shrink-0">
          <Avatar name={form.name} src={preview ?? user.avatar_url} size="lg" className="ring-0" />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            aria-label="Change photo"
            title="Change photo"
            className="absolute -right-0.5 -bottom-0.5 flex size-6 items-center justify-center rounded-full bg-white text-primary shadow-card hover:bg-primary-soft"
          >
            <Pencil className="size-3" />
          </button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => setAvatar(e.target.files?.[0] ?? null)} />
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-[26px] font-bold tracking-tight text-ink">{form.name || user.name}</h1>
          <p className="mt-0.5 text-xs text-body">
            {err.avatar ? (
              <span className="text-danger">{err.avatar}</span>
            ) : avatar ? (
              'New photo — saved when you press Save.'
            ) : user.avatar_url ? (
              <button type="button" onClick={() => removeAvatar.mutate()} disabled={removeAvatar.isPending} className="inline-flex items-center gap-1 hover:text-danger">
                <Trash2 className="size-3" /> Remove photo
              </button>
            ) : (
              'JPG or PNG.'
            )}
          </p>
        </div>
        <Link to="/profile" className="ml-auto text-[13px] font-medium text-body hover:text-ink">
          Cancel
        </Link>
      </div>

      <Section title="Personal Info" hint="You can change your personal information settings here.">
        <div className="grid gap-4 sm:grid-cols-2">
          <PillField label="Full Name" icon={UserRound} required value={form.name} onChange={set('name')} error={err.name} autoComplete="name" />
          <PillField label="Email Address" icon={Mail} type="email" required value={form.email} onChange={set('email')} error={err.email} autoComplete="email" />
          <div>
            <label htmlFor="f-phone" className="mb-1.5 block text-[13px] font-medium text-ink">
              Phone Number
            </label>
            <div className={cn('flex h-11 items-center overflow-hidden rounded-full border bg-white focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/10', err.phone ? 'border-danger' : 'border-line')}>
              <select
                aria-label="Country code"
                value={form.phone_code}
                onChange={set('phone_code')}
                className="h-full cursor-pointer border-r border-line bg-transparent pr-1 pl-3 text-sm text-ink outline-none"
              >
                {COUNTRY_CODES.map((c) => (
                  <option key={c.code} value={c.code} title={c.name}>
                    {c.iso} {c.code}
                  </option>
                ))}
              </select>
              <input
                id="f-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                value={form.phone}
                onChange={set('phone')}
                placeholder="1012345678"
                aria-invalid={!!err.phone}
                className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm text-ink outline-none placeholder:text-muted"
              />
            </div>
            {err.phone && <p className="mt-1.5 text-xs text-danger">{err.phone}</p>}
          </div>
          <div>
            <label htmlFor="f-availability" className="mb-1.5 block text-[13px] font-medium text-ink">
              Availability Status
            </label>
            <select id="f-availability" value={form.available_status} onChange={set('available_status')} className={cn(pill, 'cursor-pointer')}>
              {AVAILABILITY.map((a) => (
                <option key={a} value={a}>
                  {humanize(a)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Section>

      <Section title="Experience" hint="You can change your experience settings here.">
        <div className="grid gap-4 sm:grid-cols-2">
          <PillField label="Job Title" value={form.job_title} onChange={set('job_title')} error={err.job_title} placeholder="e.g. Senior UI/UX Designer" />
          <PillField label="Years of Experience" type="number" min={0} max={60} value={form.years_of_experience} onChange={set('years_of_experience')} error={err.years_of_experience} suffix="Years" />
          <div className="sm:col-span-2">
            <label htmlFor="f-project" className="mb-1.5 block text-[13px] font-medium text-ink">
              Current Team / Project
            </label>
            <select id="f-project" value={form.current_project_id} onChange={set('current_project_id')} className={cn(pill, 'cursor-pointer')} aria-invalid={!!err.current_project_id}>
              <option value="">Not set</option>
              {/* Keep the current one selectable even if it isn't in the loaded list. */}
              {user.current_project && !projects.data?.some((p) => p.id === user.current_project?.id) && (
                <option value={user.current_project.id}>{user.current_project.name}</option>
              )}
              {projects.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            {err.current_project_id && <p className="mt-1.5 text-xs text-danger">{err.current_project_id}</p>}
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="f-about" className="mb-1.5 block text-[13px] font-medium text-ink">
              About
            </label>
            <textarea
              id="f-about"
              rows={3}
              value={form.about}
              onChange={set('about')}
              placeholder="A short bio for your teammates."
              className="w-full resize-y rounded-[20px] border border-line bg-white px-4 py-3 text-sm text-ink outline-none placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/10"
            />
            {err.about && <p className="mt-1.5 text-xs text-danger">{err.about}</p>}
          </div>
        </div>
      </Section>

      <div className="border-t border-line pt-5">
        <Button type="submit" loading={save.isPending} className="h-11 w-full rounded-full">
          Save <Check className="size-4" />
        </Button>
      </div>
    </form>
  )
}

function PasswordSection() {
  const empty = { current_password: '', password: '', password_confirmation: '' }
  const [form, setForm] = useState(empty)
  const [mismatch, setMismatch] = useState('')
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const save = useMut(() => authApi.changePassword(form), { success: 'Password changed', silent: true, onSuccess: () => setForm(empty) })
  const err = save.fieldErrors
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (form.password !== form.password_confirmation) return setMismatch("Passwords don't match")
    setMismatch('')
    save.mutate()
  }
  return (
    <form onSubmit={onSubmit} className="mt-10">
      <Section title="Security" hint="Change your password. Use at least 8 characters.">
        <div className="grid gap-4 sm:grid-cols-3">
          <PillField label="Current password" icon={KeyRound} type="password" required autoComplete="current-password" value={form.current_password} onChange={set('current_password')} error={err.current_password} />
          <PillField label="New password" type="password" required minLength={8} autoComplete="new-password" value={form.password} onChange={set('password')} error={err.password} />
          <PillField label="Confirm new password" type="password" required autoComplete="new-password" value={form.password_confirmation} onChange={set('password_confirmation')} error={mismatch || err.password_confirmation} />
        </div>
        <div className="mt-4 flex justify-end">
          <Button type="submit" variant="outline" loading={save.isPending} className="rounded-full">
            Change password
          </Button>
        </div>
      </Section>
    </form>
  )
}

export function ProfilePage() {
  const [params, setParams] = useSearchParams()
  const editing = params.get('edit') === '1'
  const tab = (TABS.find((t) => t.value === params.get('tab'))?.value ?? 'overview') as Tab
  useDocumentTitle(editing ? 'Edit profile' : 'Profile')
  const query = useQuery({ queryKey: ['me'], queryFn: authApi.me })

  return (
    <QueryState query={query}>
      {(profile) =>
        editing ? (
          <>
            {/* Keyed so the form re-seeds after a save refreshes the profile. */}
            <EditProfile key={profile.user.updated_at ?? profile.user.id} user={profile.user} onDone={() => setParams({}, { replace: true })} />
            <PasswordSection />
          </>
        ) : (
          <>
            <ProfileHeader profile={profile} editing={false} />
            <div role="tablist" className="scrollbar-thin mb-6 flex gap-1 overflow-x-auto">
              {TABS.map((t) => (
                <button
                  key={t.value}
                  role="tab"
                  aria-selected={tab === t.value}
                  onClick={() => setParams(t.value === 'overview' ? {} : { tab: t.value }, { replace: true })}
                  className={cn(
                    '-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap transition-colors',
                    tab === t.value ? 'border-primary font-medium text-primary' : 'border-transparent text-body hover:text-ink',
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {tab === 'overview' && <Overview profile={profile} />}
            {tab === 'tasks' && <MyTasks />}
            {tab === 'files' && <MyFiles />}
          </>
        )
      }
    </QueryState>
  )
}
