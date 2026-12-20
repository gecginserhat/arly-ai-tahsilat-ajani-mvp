import { Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { AccuracyRow, DelayRow, MonthRow } from '../../engine/reports'
import { formatPercent, formatTL, formatTLCompact } from '../../lib/format'
import { ACCURACY_SERIES, FLOW_SERIES, SINGLE_SERIES_COLOR } from './series'

const axis = { tickLine: false, axisLine: { stroke: '#e2e8f0' }, tick: { fontSize: 11, fill: '#64748b' } } as const
const yAxis = { tickLine: false, axisLine: false, tick: { fontSize: 11, fill: '#94a3b8' } } as const

function Box({ title, rows }: { title: string; rows: { label: string; value: string; color?: string }[] }) {
  return (
    <div className="min-w-44 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-slate-900">{title}</p>
      {rows.map((r) => (
        <p key={r.label} className="flex items-center justify-between gap-4 text-slate-600">
          <span className="flex items-center gap-1.5">{r.color && <span className="h-2 w-2 rounded-sm" style={{ background: r.color }} />}{r.label}</span>
          <span className="tabular text-slate-800">{r.value}</span>
        </p>
      ))}
    </div>
  )
}

/**
 * Çok satırlı eksen etiketi: kelimeleri satırlara böler ama satır sonundaki boşluğu korur,
 * böylece okunan/kopyalanan metin "Menemen Toprak Seramik" kalır ("MenemenToprak" olmaz).
 */
function WrappedTick({ x = 0, y = 0, payload, width = 120 }: { x?: number; y?: number; payload?: { value: string }; width?: number }) {
  const text = String(payload?.value ?? '')
  const maxChars = Math.max(8, Math.floor(width / 6.2))
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const last = lines[lines.length - 1]
    if (last !== undefined && (last + ' ' + word).length <= maxChars) lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word)
  }
  const lh = 12
  return (
    <text x={x} y={y} textAnchor="end" fontSize={11} fill="#475569" aria-label={text}>
      {lines.map((l, i) => (
        <tspan key={i} x={x - 4} dy={i === 0 ? -((lines.length - 1) * lh) / 2 + 4 : lh}>
          {i < lines.length - 1 ? `${l} ` : l}
        </tspan>
      ))}
    </text>
  )
}

type TipProps<T> = { active?: boolean; payload?: { payload: T }[] }

export function CollectionsChart({ data }: { data: MonthRow[] }) {
  const Tip = ({ active, payload }: TipProps<MonthRow>) =>
    active && payload?.length ? <Box title={payload[0].payload.label} rows={[...FLOW_SERIES.map((s) => ({ label: s.label, value: formatTL(payload[0].payload[s.key]), color: s.color })), { label: 'Tahsilat / fatura', value: `%${Math.round((payload[0].payload.collected / Math.max(1, payload[0].payload.invoiced)) * 100)}` }]} /> : null
  return (
    <ResponsiveContainer className="chart-anim" width="100%" height={260}>
      <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barGap={3} barCategoryGap="24%">
        <CartesianGrid vertical={false} stroke="#eef2f6" />
        <XAxis dataKey="label" {...axis} />
        <YAxis {...yAxis} width={64} tickFormatter={(v) => formatTLCompact(Number(v))} />
        <Tooltip content={<Tip />} cursor={{ fill: 'rgba(21,10,53,0.05)' }} />
        {FLOW_SERIES.map((s) => <Bar isAnimationActive={false} key={s.key} dataKey={s.key} fill={s.color} radius={[4, 4, 0, 0]} />)}
      </BarChart>
    </ResponsiveContainer>
  )
}

export function DsoChart({ data }: { data: MonthRow[] }) {
  const Tip = ({ active, payload }: TipProps<MonthRow>) => (active && payload?.length ? <Box title={payload[0].payload.label} rows={[{ label: 'DSO (ay sonu)', value: `${payload[0].payload.dso} gün`, color: SINGLE_SERIES_COLOR }, { label: 'CEI (ay içi)', value: `%${payload[0].payload.cei}` }]} /> : null)
  return (
    <ResponsiveContainer className="chart-anim" width="100%" height={220}>
      <LineChart data={data} margin={{ top: 16, right: 16, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke="#eef2f6" />
        <XAxis dataKey="label" {...axis} />
        <YAxis {...yAxis} width={40} domain={[0, 'dataMax + 15']} tickFormatter={(v) => `${v}`} />
        <Tooltip content={<Tip />} />
        <Line isAnimationActive={false} type="monotone" dataKey="dso" stroke={SINGLE_SERIES_COLOR} strokeWidth={2.5} dot={{ r: 4, fill: '#fff', strokeWidth: 2 }} activeDot={{ r: 6 }}>
          <LabelList dataKey="dso" position="top" offset={10} style={{ fontSize: 11, fill: '#334155' }} />
        </Line>
      </LineChart>
    </ResponsiveContainer>
  )
}

export function DelayChart({ data }: { data: DelayRow[] }) {
  const Tip = ({ active, payload }: TipProps<DelayRow>) => (active && payload?.length ? <Box title={payload[0].payload.name} rows={[{ label: 'Ortalama gecikme', value: `${payload[0].payload.avgDelay} gün`, color: SINGLE_SERIES_COLOR }, { label: 'Ödenen fatura', value: String(payload[0].payload.paidCount) }]} /> : null)
  return (
    <ResponsiveContainer className="chart-anim chart-anim-h" width="100%" height={Math.max(200, data.length * 34)}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 40, bottom: 0, left: 0 }}>
        <CartesianGrid horizontal={false} stroke="#eef2f6" />
        <XAxis type="number" {...axis} tickFormatter={(v) => `${v} g`} />
        <YAxis type="category" dataKey="name" {...yAxis} width={130} interval={0} tick={<WrappedTick width={122} />} />
        <Tooltip content={<Tip />} cursor={{ fill: 'rgba(21,10,53,0.05)' }} />
        <Bar isAnimationActive={false} dataKey="avgDelay" fill={SINGLE_SERIES_COLOR} radius={[0, 4, 4, 0]} barSize={16}>
          <LabelList dataKey="avgDelay" position="right" formatter={(v: unknown) => `${v} gün`} style={{ fontSize: 11, fill: '#334155' }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export function AccuracyChart({ data }: { data: AccuracyRow[] }) {
  const Tip = ({ active, payload }: TipProps<AccuracyRow>) =>
    active && payload?.length ? <Box title={payload[0].payload.label} rows={[...ACCURACY_SERIES.map((s) => ({ label: s.label, value: formatTL(payload[0].payload[s.key]), color: s.color })), { label: 'Sapma', value: formatPercent(payload[0].payload.errorPct, 2) }]} /> : null
  return (
    <ResponsiveContainer className="chart-anim" width="100%" height={220}>
      <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barGap={3} barCategoryGap="28%">
        <CartesianGrid vertical={false} stroke="#eef2f6" />
        <XAxis dataKey="label" {...axis} />
        <YAxis {...yAxis} width={64} tickFormatter={(v) => formatTLCompact(Number(v))} />
        <Tooltip content={<Tip />} cursor={{ fill: 'rgba(21,10,53,0.05)' }} />
        {ACCURACY_SERIES.map((s) => <Bar isAnimationActive={false} key={s.key} dataKey={s.key} fill={s.color} radius={[4, 4, 0, 0]} />)}
      </BarChart>
    </ResponsiveContainer>
  )
}
