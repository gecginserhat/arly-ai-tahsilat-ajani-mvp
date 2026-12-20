import { Flame } from 'lucide-react'
import { useTodayWork } from '../../store/selectors'

/** Bugün insan eliyle tamamlanan işler / toplam iş (Genel bakış başlığıyla aynı kaynak) */
export function DailyProgress() {
  const { done, remaining, total } = useTodayWork()
  const pct = total ? Math.round((done / total) * 100) : 100
  return (
    <div className="rounded-xl bg-white/[0.05] p-3 ring-1 ring-white/10">
      <div className="flex items-center justify-between text-[11px]">
        <span className="flex items-center gap-1.5 font-semibold text-white">
          <Flame className="h-3.5 w-3.5 text-brand-300" aria-hidden /> Bugünün ilerlemesi
        </span>
        <span className="tabular text-brand-200/80">{done}/{total} iş</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Bugünün ilerlemesi">
        <div className="h-full rounded-full bg-brand-500 transition-[width] duration-700" style={{ width: `${Math.max(4, pct)}%` }} />
      </div>
      <p className="mt-1.5 text-[11px] text-brand-200/60">{remaining === 0 ? 'Harika! Bugünlük her şey tamam.' : `%${pct} tamamlandı — ${remaining} iş kaldı`}</p>
    </div>
  )
}
