import { useQuery } from '@tanstack/react-query'
import { Pencil, Plus, Trash2, UserCog } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { FilterSelect, Input, Select } from '@/components/ui/Form'
import { ConfirmDialog, Modal, ModalActions } from '@/components/ui/Modal'
import { Avatar, Badge, Card, EmptyState, PageHeader, Pagination, QueryState, SearchInput, Table } from '@/components/ui/Misc'
import { useAuth } from '@/context/AuthContext'
import { useDebounced, useDocumentTitle, useMut } from '@/lib/hooks'
import { usersApi } from '@/lib/services'
import { isAdmin, roleNames } from '@/lib/utils'
import { USER_ROLES, type ID, type User } from '@/types'

function UserForm({ user, onClose }: { user?: User | null; onClose: () => void }) {
  const [form, setForm] = useState({
    name: user?.name ?? '',
    email: user?.email ?? '',
    password: '',
    role: roleNames(user)[0] ?? 'Team Member',
    job_title: user?.job_title ?? '',
    phone: user?.phone ?? '',
    years_of_experience: String(user?.years_of_experience ?? ''),
    status: user?.status ?? 'active',
  })
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }))

  const save = useMut(
    () => {
      const body = {
        ...form,
        years_of_experience: form.years_of_experience === '' ? null : Number(form.years_of_experience),
        // A blank password on edit means "keep the current one".
        password: form.password || (user ? undefined : ''),
      }
      return user ? usersApi.update(user.id, body) : usersApi.create(body)
    },
    { invalidate: [['users'], ['options', 'users']], success: user ? 'User updated' : 'User created', onSuccess: onClose, silent: true },
  )
  const err = save.fieldErrors
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    save.mutate()
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">
      <Input label="Full name" required value={form.name} onChange={set('name')} error={err.name} />
      <Input label="Email" type="email" required value={form.email} onChange={set('email')} error={err.email} />
      <Input
        label="Password"
        type="password"
        required={!user}
        autoComplete="new-password"
        value={form.password}
        onChange={set('password')}
        error={err.password}
        hint={user ? 'Leave blank to keep the current password.' : 'At least 8 characters.'}
      />
      <Select label="Role" value={form.role} onChange={set('role')} error={err.role}>
        {USER_ROLES.map((r) => (
          <option key={r}>{r}</option>
        ))}
      </Select>
      <Input label="Job title" value={form.job_title} onChange={set('job_title')} error={err.job_title} />
      <Input label="Phone" type="tel" value={form.phone} onChange={set('phone')} error={err.phone} />
      <Input label="Years of experience" type="number" min={0} value={form.years_of_experience} onChange={set('years_of_experience')} error={err.years_of_experience} />
      <Select label="Status" value={form.status} onChange={set('status')} error={err.status}>
        <option value="active">Active</option>
        <option value="inactive">Inactive</option>
      </Select>
      <div className="sm:col-span-2">
        <ModalActions>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={save.isPending}>
            {user ? 'Save changes' : 'Create user'}
          </Button>
        </ModalActions>
      </div>
    </form>
  )
}

/** Administrator-only user management. */
export function UsersPage() {
  useDocumentTitle('Users')
  const { user: me } = useAuth()
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('')
  const [page, setPage] = useState(1)
  const [form, setForm] = useState<{ user: User | null } | null>(null)
  const [toDelete, setToDelete] = useState<User | null>(null)
  const q = useDebounced(search)
  const admin = isAdmin(me)

  const params = { search: q, role, page }
  const query = useQuery({ queryKey: ['users', params], queryFn: () => usersApi.list(params), enabled: admin })
  const remove = useMut((id: ID) => usersApi.remove(id), {
    invalidate: [['users'], ['options', 'users']],
    success: 'User deleted',
    onSuccess: () => setToDelete(null),
  })

  if (!admin) return <Navigate to="/dashboard" replace />

  return (
    <>
      <PageHeader
        title="Users"
        subtitle="Manage who has access to the workspace and what they can do."
        actions={
          <Button onClick={() => setForm({ user: null })}>
            <Plus className="size-4" /> New user
          </Button>
        }
      />
      <Card>
        <div className="flex flex-wrap items-center gap-2 px-5 py-3.5">
          <SearchInput
            aria-label="Search users"
            placeholder="Search by name or email…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            className="w-full sm:w-72"
          />
          <FilterSelect
            aria-label="Filter by role"
            value={role}
            onChange={(e) => {
              setRole(e.target.value)
              setPage(1)
            }}
          >
            <option value="">All roles</option>
            {USER_ROLES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </FilterSelect>
        </div>
        <QueryState query={query} isEmpty={(d) => d.items.length === 0} empty={<EmptyState icon={UserCog} title="No users found" />}>
          {({ items, meta }) => (
            <>
              <Table head={['User', 'Role', 'Job title', 'Status', '']}>
                {items.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <Avatar name={u.name} src={u.avatar_url} />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-ink">{u.name}</p>
                          <p className="truncate text-xs text-body">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td>
                      <Badge tone={roleNames(u)[0] === 'Administrator' ? 'violet' : roleNames(u)[0] === 'Project Manager' ? 'blue' : 'gray'}>
                        {roleNames(u)[0] ?? 'Team Member'}
                      </Badge>
                    </td>
                    <td className="text-body">{u.job_title ?? '—'}</td>
                    <td>
                      <Badge>{u.status}</Badge>
                    </td>
                    <td>
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" aria-label={`Edit ${u.name}`} onClick={() => setForm({ user: u })}>
                          <Pencil className="size-4" />
                        </Button>
                        {u.id !== me?.id && (
                          <Button variant="ghost" size="icon" aria-label={`Delete ${u.name}`} className="hover:text-danger" onClick={() => setToDelete(u)}>
                            <Trash2 className="size-4" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </Table>
              <Pagination meta={meta} onPage={setPage} />
            </>
          )}
        </QueryState>
      </Card>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.user ? 'Edit user' : 'New user'}>
        <UserForm key={form?.user?.id ?? 'new'} user={form?.user} onClose={() => setForm(null)} />
      </Modal>
      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && remove.mutate(toDelete.id)}
        loading={remove.isPending}
        title="Delete user?"
        message={`${toDelete?.name} will lose access to the workspace. This can't be undone.`}
      />
    </>
  )
}
