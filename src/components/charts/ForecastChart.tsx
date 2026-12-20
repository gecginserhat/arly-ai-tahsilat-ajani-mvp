import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { ForecastDay } from '../../engine/forecast'
import { formatDate, formatTL, formatTLCompact } from '../../lib/format'
import { FORECAST_SERIES } from './series'


function TooltipBox({ active, payload }: { active?: boolean; payload?: { payload: ForecastDay }[] }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="min-w-48 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-slate-900">{formatDate(d.date)}</p>
      {FORECAST_SERIES.map((s) => (
        <p key={s.key} className="flex items-center justify-between gap-4 text-slate-600">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm" style={{ background: s.color }} />
            {s.label}
          </span>
          <span className="tabular text-slate-800">{formatTL(d[s.key])}</span>
        </p>
      ))}
      <p className="mt-1 flex justify-between border-t border-slate-100 pt-1 font-medium text-slate-900">
        <span>Günlük toplam</span>
        <span className="tabular">{formatTL(d.total)}</span>
      </p>
      <p className="flex justify-between text-slate-500">
        <span>Kümülatif</span>
        <span className="tabular">{formatTL(d.cumulative)}</span>
      </p>
    </div>
  )
}

export default function ForecastChart({ days }: { days: ForecastDay[] }) {
  const data = days.map((d) => ({ ...d, tick: formatDate(d.date).slice(0, 5) }))
  return (
    <ResponsiveContainer className="chart-anim" width="100%" height={240}>
      <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap="18%">
        <CartesianGrid vertical={false} stroke="#eef2f6" />
        <XAxis dataKey="tick" tickLine={false} axisLine={{ stroke: '#e2e8f0' }} tick={{ fontSize: 11, fill: '#64748b' }} interval={4} />
        <YAxis tickLine={false} axisLine={false} width={64} tick={{ fontSize: 11, fill: '#94a3b8' }} tickFormatter={(v) => formatTLCompact(Number(v))} />
        <Tooltip content={<TooltipBox />} cursor={{ fill: 'rgba(21,10,53,0.05)' }} />
        {FORECAST_SERIES.map((s, i) => (
          <Bar isAnimationActive={false} key={s.key} dataKey={s.key} stackId="a" fill={s.color} stroke="#fff" strokeWidth={1} radius={i === FORECAST_SERIES.length - 1 ? [4, 4, 0, 0] : 0} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}
