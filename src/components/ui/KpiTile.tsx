import type { LucideIcon } from 'lucide-react'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { Sparkline } from './Sparkline'

interface KpiTileProps {
  label: string
  value: string
  icon: LucideIcon
  hint?: string
  /** önceki döneme göre değişim (ham sayı) */
  delta?: number
  deltaLabel?: string
  /** artış iyi mi? (DSO için false) */
  upIsGood?: boolean
  formatDelta?: (n: number) => string
  trend?: number[]
  accent?: 'brand' | 'rose' | 'emerald' | 'amber'
}

const ACCENT = {
  brand: { chip: 'bg-brand-50 text-brand-700', spark: 'text-brand-500' },
  rose: { chip: 'bg-rose-50 text-rose-600', spark: 'text-rose-500' },
  emerald: { chip: 'bg-emerald-50 text-emerald-600', spark: 'text-emerald-500' },
  amber: { chip: 'bg-amber-50 text-amber-600', spark: 'text-amber-500' },
}

export function KpiTile({ label, value, icon: Icon, hint, delta, deltaLabel, upIsGood = true, formatDelta, trend, accent = 'brand' }: KpiTileProps) {
  const a = ACCENT[accent]
  const flat = delta === undefined || Math.abs(delta) < 0.05
  const good = !flat && (delta! > 0) === upIsGood
  const DeltaIcon = flat ? Minus : delta! > 0 ? ArrowUpRight : ArrowDownRight
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(21,10,53,0.04),0_4px_16px_-8px_rgba(21,10,53,0.08)] transition hover:-translate-y-0.5 hover:shadow-[0_8px_24px_-12px_rgba(21,10,53,0.25)]">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${a.chip}`}>
          <Icon className="h-[18px] w-[18px]" aria-hidden />
        </span>
      </div>
      <p className="mt-1 text-[26px] font-semibold leading-tight tracking-tight text-slate-900">{value}</p>
      <div className="mt-1 flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        {delta !== undefined && (
          <span
            className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-medium ${
              flat ? 'bg-slate-100 text-slate-600' : good ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
            }`}
          >
            <DeltaIcon className="h-3 w-3" aria-hidden />
            {formatDelta ? formatDelta(Math.abs(delta)) : Math.abs(delta).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}
          </span>
        )}
        {deltaLabel && <span className="text-slate-400">{deltaLabel}</span>}
        {hint && <span className="text-slate-500">{hint}</span>}
      </div>
      {trend && trend.length > 1 && <Sparkline values={trend} tone={a.spark} className="mt-3 w-full opacity-90" height={34} />}
    </div>
  )
}
