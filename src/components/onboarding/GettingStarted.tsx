import { ArrowRight, CircleCheck, Circle, PlayCircle, Rocket, X } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { CHECKLIST } from '../../lib/onboarding'
import { useOnboarding } from '../../store/onboarding'
import { AGENT_ID, useStore } from '../../store/useStore'
import { Button } from '../ui/Button'

/** Genel bakıştaki "İlk adımlar" kartı: beş gerçek işi denetim kaydından izler */
export function GettingStarted() {
  const hidden = useOnboarding((s) => s.checklistHidden)
  const since = useOnboarding((s) => s.checklistSince)
  const visited = useOnboarding((s) => s.visited)
  const audit = useStore((s) => s.audit)
  const { hideChecklist, startTour } = useOnboarding.getState()

  const items = useMemo(() => {
    const mine = audit.filter((a) => a.actorId !== AGENT_ID && !a.seeded && a.at >= since)
    return CHECKLIST.map((c) => ({ ...c, isDone: c.done(mine, visited) }))
  }, [audit, since, visited])

  if (hidden) return null
  const done = items.filter((i) => i.isDone).length
  const all = done === items.length
  const pct = Math.round((done / items.length) * 100)
  const nextItem = items.find((i) => !i.isDone)

  return (
    <section className="rounded-2xl border border-brand-200 bg-white p-5 shadow-[0_1px_2px_rgba(21,10,53,0.04)]" aria-labelledby="ilk-adimlar">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Rocket className="h-5 w-5" aria-hidden /></span>
          <div className="min-w-0">
            <h2 id="ilk-adimlar" className="text-sm font-semibold text-slate-900">{all ? 'Tebrikler, temel işleri tamamladınız' : 'İlk adımlar'}</h2>
            <p className="text-xs text-slate-500">{all ? 'Arly’nin günlük akışını artık biliyorsunuz. Bu kartı kapatabilirsiniz.' : 'Beş kısa görevle Arly’nin günlük akışını deneyin. Tamamladıkça işaretlenir.'}</p>
          </div>
        </div>
        <button type="button" onClick={hideChecklist} className="-mr-1 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="İlk adımlar kartını gizle">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-brand-50" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={items.length} aria-label="İlk adımlar ilerlemesi">
          <div className="h-full rounded-full bg-brand-500 transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </div>
        <span className="text-xs font-semibold tabular text-slate-700">{done}/{items.length}</span>
      </div>

      <ol className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        {items.map((i) => (
          <li key={i.id}>
            <Link
              to={i.path}
              className={`group flex h-full items-start gap-2.5 rounded-xl border p-3 text-sm transition ${i.isDone ? 'border-emerald-100 bg-emerald-50/60' : i.id === nextItem?.id ? 'border-brand-300 bg-brand-50/60 hover:bg-brand-50' : 'border-slate-200 hover:border-brand-200 hover:bg-slate-50'}`}
            >
              {i.isDone ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-label="Tamamlandı" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-300" aria-label="Bekliyor" />}
              <span className="min-w-0">
                <span className={`block font-medium leading-snug ${i.isDone ? 'text-slate-500 line-through decoration-slate-300' : 'text-slate-800'}`}>{i.title}</span>
                <span className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                  {i.hint} {!i.isDone && <ArrowRight className="h-3 w-3 transition group-hover:translate-x-0.5" aria-hidden />}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ol>

      <div className="mt-3 flex justify-end">
        <Button size="sm" variant="ghost" icon={PlayCircle} onClick={startTour}>Turu yeniden izle</Button>
      </div>
    </section>
  )
}
