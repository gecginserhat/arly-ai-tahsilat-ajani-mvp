import type { ReactNode } from 'react'

/** Ortak form alanı stilleri */
export const inputCls =
  'h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100'
export const textareaCls =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100'

export function Field({ label, hint, children, className = '' }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={`block text-sm ${className}`}>
      <span className="mb-1 block text-xs font-medium text-slate-500">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-slate-400">{hint}</span>}
    </label>
  )
}

/** Küçük özet kutusu (sayfa üstü istatistikleri için) */
export function StatBox({ label, value, hint, tone = 'slate', icon: Icon }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'slate' | 'brand' | 'emerald' | 'amber' | 'rose' | 'accent'; icon?: React.ComponentType<{ className?: string }> }) {
  const tones = {
    slate: 'bg-slate-100 text-slate-600',
    brand: 'bg-brand-50 text-brand-700',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    rose: 'bg-rose-50 text-rose-600',
    accent: 'bg-accent-50 text-accent-700',
  }
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-[0_1px_2px_rgba(21,10,53,0.04)] sm:p-4">
      {Icon && (
        <span className={`hidden h-10 w-10 shrink-0 sm:flex items-center justify-center rounded-xl ${tones[tone]}`}>
          <Icon className="h-5 w-5" />
        </span>
      )}
      <div className="min-w-0">
        <p className="text-xs font-medium leading-snug text-slate-500 sm:truncate">{label}</p>
        <p className="tabular text-lg font-semibold text-slate-900">{value}</p>
        {hint && <p className="text-[11px] leading-snug text-slate-400 sm:truncate">{hint}</p>}
      </div>
    </div>
  )
}

/** Tablo başlık hücresi stili */
export const thCls = 'px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500'
export const tdCls = 'px-4 py-3 align-middle'
