import { useMemo } from 'react'
import { openAmount } from '../../engine/invoices'
import { formatDate, formatTL } from '../../lib/format'
import { todayISO } from '../../store/selectors'
import { useStore } from '../../store/useStore'
import { inputCls } from '../ui/form'

/** Müşteri seçimi (kısa ad sırasıyla) */
export function CustomerSelect({ value, onChange, placeholder = 'Müşteri seçin' }: { value: string; onChange: (id: string) => void; placeholder?: string }) {
  const customers = useStore((s) => s.customers)
  const sorted = useMemo(() => [...customers].sort((a, b) => a.shortName.localeCompare(b.shortName, 'tr')), [customers])
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={inputCls}>
      <option value="">{placeholder}</option>
      {sorted.map((c) => (
        <option key={c.id} value={c.id}>
          {c.shortName} · {c.code}
        </option>
      ))}
    </select>
  )
}

/** Bir müşterinin açık faturalarından seçim (çoklu) */
export function InvoicePicker({ customerId, selected, onChange, max = 'max-h-56' }: { customerId: string; selected: string[]; onChange: (ids: string[]) => void; max?: string }) {
  const all = useStore((s) => s.invoices)
  const today = todayISO()
  const invoices = useMemo(
    () => all.filter((i) => i.customerId === customerId && openAmount(i) > 0).sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1)),
    [all, customerId],
  )
  if (!customerId) return <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-400">Önce müşteri seçin.</p>
  if (!invoices.length) return <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-400">Bu müşterinin açık faturası yok.</p>
  return (
    <div className={`space-y-1.5 overflow-y-auto pr-1 scrollbar-thin ${max}`}>
      {invoices.map((i) => {
        const late = i.dueDate < today
        return (
          <label key={i.id} className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm transition ${selected.includes(i.id) ? 'border-brand-300 bg-brand-50/60' : 'border-slate-200 hover:bg-slate-50'}`}>
            <input type="checkbox" className="accent-brand-600" checked={selected.includes(i.id)} onChange={(e) => onChange(e.target.checked ? [...selected, i.id] : selected.filter((x) => x !== i.id))} />
            <span className="flex-1 font-medium text-slate-800">{i.no}</span>
            <span className={`text-xs ${late ? 'text-rose-600' : 'text-slate-500'}`}>vade {formatDate(i.dueDate)}</span>
            <span className="tabular text-slate-900">{formatTL(openAmount(i))}</span>
          </label>
        )
      })}
    </div>
  )
}
