import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { AgingBucket } from '../../engine/metrics'
import { formatTL, formatTLCompact } from '../../lib/format'
import { AGING_COLORS } from './series'


interface Props {
  data: AgingBucket[]
  onSelect?: (key: string) => void
}

function TooltipBox({ active, payload }: { active?: boolean; payload?: { payload: AgingBucket }[] }) {
  if (!active || !payload?.length) return null
  const b = payload[0].payload
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      <p className="font-semibold text-slate-900">{b.label}</p>
      <p className="mt-0.5 tabular text-slate-700">{formatTL(b.amount)}</p>
      <p className="text-slate-500">{b.count} fatura</p>
    </div>
  )
}

export default function AgingChart({ data, onSelect }: Props) {
  return (
    <ResponsiveContainer className="chart-anim" width="100%" height={250}>
      <BarChart data={data} margin={{ top: 24, right: 8, bottom: 0, left: 8 }} barCategoryGap="22%">
        <CartesianGrid vertical={false} stroke="#eef2f6" />
        <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: '#e2e8f0' }} tick={{ fontSize: 12, fill: '#64748b' }} />
        <YAxis hide />
        <Tooltip content={<TooltipBox />} cursor={{ fill: 'rgba(21,10,53,0.04)' }} />
        <Bar isAnimationActive={false} dataKey="amount" radius={[4, 4, 0, 0]} onClick={(d) => onSelect?.((d as unknown as AgingBucket).key)} style={{ cursor: onSelect ? 'pointer' : undefined }}>
          {data.map((d) => (
            <Cell key={d.key} fill={AGING_COLORS[d.key]} />
          ))}
          <LabelList dataKey="amount" position="top" formatter={(v) => formatTLCompact(Number(v))} style={{ fontSize: 12, fill: '#334155', fontWeight: 600 }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}
