import { CheckCircle2, Info, TriangleAlert, X, XCircle } from 'lucide-react'
import { useToasts, type ToastTone } from '../../store/toast'

const STYLE: Record<ToastTone, { icon: typeof Info; cls: string; bar: string }> = {
  basari: { icon: CheckCircle2, cls: 'text-emerald-600', bar: 'bg-emerald-500' },
  bilgi: { icon: Info, cls: 'text-brand-600', bar: 'bg-brand-500' },
  uyari: { icon: TriangleAlert, cls: 'text-amber-600', bar: 'bg-amber-500' },
  hata: { icon: XCircle, cls: 'text-rose-600', bar: 'bg-rose-500' },
}

/** Sağ altta beliren başarı/bilgi bildirimleri */
export function Toaster() {
  const { toasts, dismiss } = useToasts()
  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-20 z-[70] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-5 lg:bottom-5" aria-live="polite">
      {toasts.map((t) => {
        const s = STYLE[t.tone]
        const Icon = s.icon
        return (
          <div key={t.id} className="pointer-events-auto relative w-full overflow-hidden rounded-xl border border-slate-200 bg-white/95 shadow-lg shadow-slate-900/10 backdrop-blur animate-slide-in sm:w-96">
            <div className="flex items-start gap-3 p-3.5 pr-9">
              <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${s.cls}`} aria-hidden />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">{t.title}</p>
                {t.description && <p className="mt-0.5 text-sm text-slate-600">{t.description}</p>}
              </div>
              <button type="button" onClick={() => dismiss(t.id)} className="absolute right-2 top-2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Bildirimi kapat">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className={`h-0.5 origin-left ${s.bar} animate-[toastbar_4.2s_linear_both]`} />
          </div>
        )
      })}
      <style>{'@keyframes toastbar{from{transform:scaleX(1)}to{transform:scaleX(0)}}'}</style>
    </div>
  )
}
