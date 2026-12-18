import { Flame } from 'lucide-react'
import { todayISO, useNavCounts } from '../../store/selectors'
import { useStore } from '../../store/useStore'

const DONE_ACTIONS = ['Taslak', 'Cevap işlendi', 'Arama kaydedildi', 'Banka hareketi eşleştirildi', 'Ödeme sözü kaydedildi', 'İtiraz kaydı açıldı', 'Görev tamamlandı']

/** Bugün insan eliyle tamamlanan işler / toplam iş */
export function DailyProgress() {
  const counts = useNavCounts()
  const today = todayISO()
  const done = useStore((s) => s.audit.filter((a) => a.actorId !== 'agent' && a.at.startsWith(today) && DONE_ACTIONS.some((d) => a.action.startsWith(d))).length)
  const remaining = counts['/onay-kuyrugu'] + counts['/gelen-cevaplar'] + counts['/arama-listesi'] + counts['/banka-mutabakati']
  const total = done + remaining
  const pct = total ? Math.round((done / total) * 100) : 100
  return (
    <div className="rounded-xl bg-white/[0.05] p-3 ring-1 ring-white/10">
      <div className="flex items-center justify-between text-[11px]">
        <span className="flex items-center gap-1.5 font-semibold text-white">
          <Flame className="h-3.5 w-3.5 text-orange-300" aria-hidden /> Bugünün ilerlemesi
        </span>
        <span className="tabular text-indigo-200/80">{done}/{total} iş</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Bugünün ilerlemesi">
        <div className="h-full rounded-full bg-gradient-to-r from-cyan-300 via-indigo-400 to-fuchsia-400 transition-[width] duration-700" style={{ width: `${Math.max(4, pct)}%` }} />
      </div>
      <p className="mt-1.5 text-[11px] text-indigo-200/60">{pct === 100 ? 'Harika! Bugünlük her şey tamam.' : `%${pct} tamamlandı — ${remaining} iş kaldı`}</p>
    </div>
  )
}
