import { useQuery } from '@tanstack/react-query'
import { ScrollText } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { CheckList, FilterSelect, Input, Select } from '@/components/ui/Form'
import { Avatar, Badge, Card, CardHeader, EmptyState, PageHeader, Pagination, QueryState, SearchInput, Table, Tabs } from '@/components/ui/Misc'
import { useAuth } from '@/context/AuthContext'
import { useDebounced, useDocumentTitle, useMut } from '@/lib/hooks'
import { adminApi } from '@/lib/services'
import { formatDate, humanize, isAdmin } from '@/lib/utils'
import { ACTIVITY_CATEGORIES, USER_ROLES, type AiSetting, type AiSettingValue } from '@/types'

type Tab = 'ai' | 'audit'

/** Known choices for list-valued settings; values the server returns are always kept selectable. */
const LIST_OPTIONS: Record<string, readonly string[]> = {
  ai_allowed_roles: USER_ROLES,
  ai_features_enabled: ['meeting_summary', 'project_insights', 'task_recommendations', 'smart_search'],
}
const SELECT_OPTIONS: Record<string, { value: string; label: string }[]> = {
  ai_summary_language: [
    { value: 'en', label: 'English' },
    { value: 'ar', label: 'Arabic' },
  ],
}

const label = (key: string) =>
  humanize(key.replace(/^ai_/, ''))
    .replace(/\bAi\b/, 'AI')
    .replace(/\bPii\b/, 'PII')
const asList = (v: AiSettingValue) => (Array.isArray(v) ? v.map(String) : [])
const asText = (v: AiSettingValue) => (v == null || Array.isArray(v) ? '' : String(v))
const asBool = (v: AiSettingValue) => v === true || v === 'true' || v === 1 || v === '1'

/** Convert an edited value back to what the setting's type expects. */
function coerce(setting: AiSetting, value: AiSettingValue): AiSettingValue {
  if (setting.type === 'boolean') return asBool(value)
  if (setting.type === 'json') return asList(value)
  const text = asText(value).trim()
  if (setting.type === 'integer') return text === '' ? null : Number(text)
  return text === '' ? null : text
}

function SettingField({ setting, value, onChange }: { setting: AiSetting; value: AiSettingValue; onChange: (v: AiSettingValue) => void }) {
  const { key, type, description } = setting
  const hint = description ?? undefined

  if (type === 'boolean') {
    return (
      <label className="flex cursor-pointer items-start gap-3 rounded-[10px] border border-line px-4 py-3 has-checked:border-primary/30 has-checked:bg-primary-soft/40 sm:col-span-2">
        <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={asBool(value)} onChange={(e) => onChange(e.target.checked)} />
        <span className="min-w-0">
          <span className="block text-sm font-medium text-ink">{label(key)}</span>
          {hint && <span className="mt-0.5 block text-xs text-body">{hint}</span>}
        </span>
      </label>
    )
  }

  if (type === 'json') {
    const current = asList(value)
    const options = [...new Set([...(LIST_OPTIONS[key] ?? []), ...current])]
    return (
      <div className="sm:col-span-2">
        <CheckList label={label(key)} options={options.map((o) => ({ value: o, label: humanize(o) }))} value={current} onChange={onChange} />
        {hint && <p className="mt-1.5 text-xs text-body">{hint}</p>}
      </div>
    )
  }

  const select = SELECT_OPTIONS[key]
  if (select) {
    return (
      <Select label={label(key)} hint={hint} value={asText(value)} onChange={(e) => onChange(e.target.value)}>
        {select.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    )
  }

  const numeric = type === 'integer' || key === 'ai_temperature'
  return (
    <Input
      label={label(key)}
      hint={hint}
      type={numeric ? 'number' : 'text'}
      min={numeric ? 0 : undefined}
      step={key === 'ai_temperature' ? 0.1 : undefined}
      max={key === 'ai_temperature' ? 2 : undefined}
      value={asText(value)}
      onChange={(e) => onChange(e.target.value)}
    />
  )
}

function AiSettingsForm({ settings }: { settings: AiSetting[] }) {
  const initial = Object.fromEntries(settings.map((s) => [s.key, s.value]))
  const [values, setValues] = useState<Record<string, AiSettingValue>>(initial)
  const changed = settings.filter((s) => JSON.stringify(coerce(s, values[s.key])) !== JSON.stringify(coerce(s, s.value)))

  const save = useMut(() => adminApi.updateAiSettings(changed.map((s) => ({ key: s.key, value: coerce(s, values[s.key]) }))), {
    invalidate: [['ai-settings']],
    success: 'AI settings saved',
  })
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (changed.length) save.mutate()
  }
  const lastUpdate = settings.reduce<AiSetting | null>((a, s) => (!a || (s.updated_at ?? '') > (a.updated_at ?? '') ? s : a), null)

  return (
    <Card className="p-5 sm:p-6">
      <form onSubmit={onSubmit}>
        <div className="grid gap-4 sm:grid-cols-2">
          {settings.map((s) => (
            <SettingField key={s.key} setting={s} value={values[s.key]} onChange={(v) => setValues((prev) => ({ ...prev, [s.key]: v }))} />
          ))}
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
          {lastUpdate?.updated_at && (
            <p className="mr-auto text-xs text-body">
              Last changed {formatDate(lastUpdate.updated_at, true)}
              {lastUpdate.updated_by?.name && ` by ${lastUpdate.updated_by.name}`}
            </p>
          )}
          <Button variant="outline" disabled={!changed.length || save.isPending} onClick={() => setValues(initial)}>
            Discard
          </Button>
          <Button type="submit" loading={save.isPending} disabled={!changed.length}>
            {changed.length > 1 ? `Save ${changed.length} changes` : 'Save changes'}
          </Button>
        </div>
      </form>
    </Card>
  )
}

function AiSettingsTab() {
  const query = useQuery({ queryKey: ['ai-settings'], queryFn: adminApi.aiSettings })
  return (
    <QueryState query={query}>
      {/* Keyed so the form re-seeds after a save refreshes the settings. */}
      {(settings) => <AiSettingsForm key={settings.map((s) => s.updated_at).join()} settings={settings} />}
    </QueryState>
  )
}

function AuditLogTab() {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [page, setPage] = useState(1)
  const q = useDebounced(search)
  const params = { search: q, category, page, per_page: 20 }
  const query = useQuery({ queryKey: ['audit-logs', params], queryFn: () => adminApi.auditLogs(params), placeholderData: (prev) => prev })

  return (
    <Card>
      <CardHeader title="Audit log" />
      <div className="flex flex-wrap items-center gap-2 px-5 pb-3.5">
        <SearchInput
          aria-label="Search audit log"
          placeholder="Search actions…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(1)
          }}
          className="w-full sm:w-72"
        />
        <FilterSelect
          aria-label="Filter by category"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value)
            setPage(1)
          }}
        >
          <option value="">All categories</option>
          {ACTIVITY_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {humanize(c)}
            </option>
          ))}
        </FilterSelect>
      </div>
      <QueryState query={query} isEmpty={(d) => d.items.length === 0} empty={<EmptyState icon={ScrollText} title="No matching entries" />}>
        {({ items, meta }) => (
          <>
            <Table head={['When', 'User', 'Category', 'Event', 'IP address']}>
              {items.map((log) => (
                <tr key={log.id} className="align-top">
                  <td className="whitespace-nowrap text-body">{formatDate(log.created_at, true)}</td>
                  <td>
                    {log.user ? (
                      <span className="flex items-center gap-2 whitespace-nowrap">
                        <Avatar name={log.user.name} src={log.user.avatar_url} size="xs" />
                        <span className="max-w-40 truncate text-ink">{log.user.name}</span>
                      </span>
                    ) : (
                      <span className="text-muted">System</span>
                    )}
                  </td>
                  <td>
                    <Badge tone="blue">{humanize(log.category)}</Badge>
                  </td>
                  <td className="max-w-md">
                    <p className="text-ink">{log.description || humanize(log.action)}</p>
                    {log.payload && Object.keys(log.payload).length > 0 && (
                      <details className="mt-1 text-xs text-body">
                        <summary className="cursor-pointer select-none hover:text-ink">Details</summary>
                        <pre className="scrollbar-thin mt-1.5 max-h-48 overflow-auto rounded-md bg-surface p-2.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap">
                          {JSON.stringify(log.payload, null, 2)}
                        </pre>
                      </details>
                    )}
                  </td>
                  <td className="whitespace-nowrap text-body tabular-nums">{log.ip_address ?? '—'}</td>
                </tr>
              ))}
            </Table>
            <Pagination meta={meta} onPage={setPage} />
          </>
        )}
      </QueryState>
    </Card>
  )
}

/** Administrator-only workspace settings: AI configuration and the audit trail. */
export function AdminPage() {
  useDocumentTitle('Administration')
  const { user } = useAuth()
  const [tab, setTab] = useState<Tab>('ai')
  if (!isAdmin(user)) return <Navigate to="/dashboard" replace />
  return (
    <>
      <PageHeader title="Administration" subtitle="Configure the AI assistant and review everything that happens in the workspace." />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'ai', label: 'AI settings' },
          { value: 'audit', label: 'Audit log' },
        ]}
      />
      {tab === 'ai' ? <AiSettingsTab /> : <AuditLogTab />}
    </>
  )
}
