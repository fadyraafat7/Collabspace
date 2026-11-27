import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { EmptyState } from '@/components/ui/Misc'
import { humanize, isObj } from '@/lib/utils'
import { BarChart3 } from 'lucide-react'

// Categorical order is fixed; validated for CVD separation on a white surface.
const SERIES = ['#005afb', '#e07b00', '#2a9d6f', '#8a5cf5']
const X_KEYS = ['label', 'month', 'name', 'date', 'period', 'day', 'week', 'status', 'priority', 'title']
// Identifiers and calendar positions are numeric but aren't measures.
const isMeasure = (k: string) => k !== 'id' && k !== 'year' && !/(_id|_number|_index)$/.test(k)

interface Series {
  rows: Record<string, unknown>[]
  x: string
  keys: string[]
}

const isNum = (v: unknown) => (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v !== '' && !Number.isNaN(Number(v)))

/**
 * Chart payloads from the API aren't documented, so detect the common shapes:
 * rows `[{ month, created, completed }]`, columns `{ labels, datasets | series }`,
 * or a plain `{ label: number }` map.
 */
function toSeries(data: unknown, depth = 0): Series | null {
  if (depth > 2 || data == null) return null

  if (Array.isArray(data)) {
    const rows = data.filter(isObj)
    if (!rows.length) return null
    const first = rows[0]
    const x = X_KEYS.find((k) => typeof first[k] === 'string') ?? Object.keys(first).find((k) => typeof first[k] === 'string' && !isNum(first[k]))
    const keys = Object.keys(first).filter((k) => k !== x && isMeasure(k) && rows.some((r) => isNum(r[k])))
    if (!x || !keys.length) return null
    return {
      x,
      keys: keys.slice(0, SERIES.length),
      rows: rows.map((r) => ({ ...r, ...Object.fromEntries(keys.map((k) => [k, Number(r[k]) || 0])) })),
    }
  }

  if (!isObj(data)) return null

  if (Array.isArray(data.labels)) {
    const labels = data.labels as unknown[]
    const cols: Record<string, unknown[]> = {}
    const sets = data.datasets ?? data.series
    if (Array.isArray(sets)) {
      sets.filter(isObj).forEach((s, i) => {
        const values = s.data ?? s.values
        if (Array.isArray(values)) cols[String(s.label ?? s.name ?? `Series ${i + 1}`)] = values
      })
    } else {
      for (const [k, v] of Object.entries(isObj(sets) ? sets : data)) {
        if (k !== 'labels' && Array.isArray(v) && v.every(isNum)) cols[k] = v
      }
    }
    const keys = Object.keys(cols).slice(0, SERIES.length)
    if (!keys.length) return null
    return {
      x: 'label',
      keys,
      rows: labels.map((label, i) => ({ label: String(label), ...Object.fromEntries(keys.map((k) => [k, Number(cols[k][i]) || 0])) })),
    }
  }

  const entries = Object.entries(data)
  if (entries.length > 1 && entries.every(([, v]) => isNum(v))) {
    return { x: 'label', keys: ['value'], rows: entries.map(([k, v]) => ({ label: humanize(k), value: Number(v) })) }
  }
  // `{ pending: { count } }`-style maps and wrappers like `{ chart: [...] }`.
  if (entries.length > 1 && entries.every(([, v]) => isObj(v) && isNum(v.count ?? v.total ?? v.value))) {
    return {
      x: 'label',
      keys: ['value'],
      rows: entries.map(([k, v]) => {
        const o = v as Record<string, unknown>
        return { label: humanize(String(o.label ?? k)), value: Number(o.count ?? o.total ?? o.value) }
      }),
    }
  }
  for (const [, v] of entries) {
    const nested = toSeries(v, depth + 1)
    if (nested) return nested
  }
  return null
}

interface Props {
  data: unknown
  type?: 'bar' | 'area'
  height?: number
}

export function AutoChart({ data, type = 'bar', height = 260 }: Props) {
  const series = toSeries(data)
  if (!series || series.rows.every((r) => series.keys.every((k) => !r[k]))) {
    return <EmptyState compact icon={BarChart3} title="No chart data yet" message="This fills in as work gets tracked." />
  }
  const { rows, x, keys } = series
  const axis = { tick: { fontSize: 11, fill: '#718096' }, tickLine: false, axisLine: false } as const
  const common = (
    <>
      <CartesianGrid stroke="#eef0f3" vertical={false} />
      <XAxis dataKey={x} {...axis} interval="preserveStartEnd" />
      <YAxis {...axis} width={32} allowDecimals={false} />
      <Tooltip
        cursor={{ fill: 'rgb(0 90 251 / 0.05)', stroke: '#d6dae1' }}
        itemSorter={(item) => keys.indexOf(String(item.dataKey))}
        formatter={(value, name) => [value, humanize(String(name))]}
        contentStyle={{ borderRadius: 10, border: '1px solid #e9e9ea', fontSize: 12, boxShadow: '0 8px 24px -8px rgb(16 24 40 / 0.18)' }}
      />
      {keys.length > 1 && (
        <Legend
          itemSorter={null}
          iconType="circle"
          iconSize={8}
          formatter={(v) => <span style={{ color: '#000712', fontSize: 12 }}>{humanize(String(v))}</span>}
        />
      )}
    </>
  )
  return (
    <div style={{ height }} role="img" aria-label={`Chart of ${keys.map(humanize).join(', ')} by ${humanize(x)}`}>
      <ResponsiveContainer width="100%" height="100%">
        {type === 'area' ? (
          <AreaChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            {common}
            {keys.map((k, i) => (
              <Area key={k} type="monotone" dataKey={k} stroke={SERIES[i]} strokeWidth={2} fill={SERIES[i]} fillOpacity={0.08} animationDuration={400} activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }} />
            ))}
          </AreaChart>
        ) : (
          <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2}>
            {common}
            {keys.map((k, i) => (
              <Bar key={k} dataKey={k} fill={SERIES[i]} radius={[4, 4, 0, 0]} maxBarSize={28} animationDuration={400} />
            ))}
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  )
}
