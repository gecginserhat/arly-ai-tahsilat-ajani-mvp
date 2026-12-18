import { Building2, CornerDownLeft, FileText, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { normalizeTR } from '../../engine/text'
import { NAV_ITEMS } from '../../lib/nav'
import { formatTL } from '../../lib/format'
import { openAmount } from '../../engine/invoices'
import { useStore } from '../../store/useStore'

interface Item {
  id: string
  label: string
  sub?: string
  group: 'Sayfalar' | 'Müşteriler' | 'Faturalar'
  icon: typeof Search
  to: string
}

/** Ctrl/⌘ + K ile açılan hızlı arama: sayfa, müşteri, fatura */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const customers = useStore((s) => s.customers)
  const invoices = useStore((s) => s.invoices)

  useEffect(() => {
    if (open) {
      setQ('')
      setActive(0)
      setTimeout(() => inputRef.current?.focus(), 10)
    }
  }, [open])

  const items = useMemo<Item[]>(() => {
    const nq = normalizeTR(q)
    const match = (s: string) => !nq || normalizeTR(s).includes(nq)
    const pages: Item[] = NAV_ITEMS.filter((n) => match(n.label)).map((n) => ({ id: n.path, label: n.label, sub: n.description, group: 'Sayfalar', icon: n.icon, to: n.path }))
    const cust: Item[] = customers
      .filter((c) => nq && (match(c.name) || match(c.contactName) || match(c.code)))
      .slice(0, 6)
      .map((c) => ({ id: c.id, label: c.shortName, sub: `${c.code} · ${c.contactName}`, group: 'Müşteriler', icon: Building2, to: `/musteriler/${c.id}` }))
    const inv: Item[] = invoices
      .filter((i) => nq.length >= 3 && normalizeTR(i.no).includes(nq))
      .slice(0, 5)
      .map((i) => ({
        id: i.id, label: i.no, sub: `${customers.find((c) => c.id === i.customerId)?.shortName} · açık ${formatTL(openAmount(i))}`,
        group: 'Faturalar', icon: FileText, to: `/faturalar?q=${i.no}`,
      }))
    return [...cust, ...inv, ...pages].slice(0, 14)
  }, [q, customers, invoices])

  if (!open) return null
  const go = (it?: Item) => {
    if (!it) return
    navigate(it.to)
    onClose()
  }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(items.length - 1, a + 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)) }
    if (e.key === 'Enter') go(items[active])
    if (e.key === 'Escape') onClose()
  }

  let lastGroup = ''
  return createPortal(
    <div className="fixed inset-0 z-[65] flex items-start justify-center p-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Hızlı arama">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200 animate-pop">
        <div className="flex items-center gap-3 border-b border-slate-100 px-4">
          <Search className="h-5 w-5 text-slate-400" aria-hidden />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => { setQ(e.target.value); setActive(0) }}
            onKeyDown={onKey}
            placeholder="Müşteri, fatura no veya sayfa ara…"
            className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-slate-400"
            aria-label="Ara"
          />
          <kbd className="rounded border border-slate-200 px-1.5 py-0.5 text-[11px] text-slate-400">Esc</kbd>
        </div>
        <ul className="max-h-[50vh] overflow-y-auto p-2 scrollbar-thin" role="listbox">
          {items.length === 0 && <li className="px-3 py-8 text-center text-sm text-slate-500">Sonuç bulunamadı.</li>}
          {items.map((it, i) => {
            const header = it.group !== lastGroup ? it.group : null
            lastGroup = it.group
            const Icon = it.icon
            return (
              <li key={it.group + it.id}>
                {header && <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{header}</p>}
                <button
                  type="button"
                  role="option"
                  aria-selected={i === active}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(it)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left ${i === active ? 'bg-brand-50' : ''}`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${i === active ? 'text-brand-700' : 'text-slate-400'}`} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-900">{it.label}</span>
                    {it.sub && <span className="block truncate text-xs text-slate-500">{it.sub}</span>}
                  </span>
                  {i === active && <CornerDownLeft className="h-4 w-4 text-brand-500" aria-hidden />}
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </div>,
    document.body,
  )
}
