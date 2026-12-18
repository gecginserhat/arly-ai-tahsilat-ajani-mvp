import { Bell, ClipboardCheck, Handshake, Landmark, MessageSquareText, ScrollText } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useNavCounts } from '../../store/selectors'
import { useStore } from '../../store/useStore'

/** Üst çubuktaki bildirim menüsü: dikkat isteyen işler */
export function Notifications() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const counts = useNavCounts()
  const broken = useStore((s) => s.promises.filter((p) => p.status === 'bozuldu' && p.followUpTaskId && s.tasks.some((t) => t.id === p.followUpTaskId && t.status === 'acik')).length)
  const bounced = useStore((s) => s.cheques.filter((c) => c.status === 'karsiliksiz' || c.status === 'protestolu').length)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  const items = [
    { n: counts['/onay-kuyrugu'], text: 'mesaj taslağı onayınızı bekliyor', to: '/onay-kuyrugu', icon: ClipboardCheck, tone: 'text-brand-600 bg-brand-50' },
    { n: counts['/gelen-cevaplar'], text: 'müşteri cevabı işlenmedi', to: '/gelen-cevaplar', icon: MessageSquareText, tone: 'text-sky-600 bg-sky-50' },
    { n: broken, text: 'ödeme sözü bozuldu, takip görevi açık', to: '/odeme-sozleri', icon: Handshake, tone: 'text-rose-600 bg-rose-50' },
    { n: counts['/banka-mutabakati'], text: 'banka hareketi eşleşme bekliyor', to: '/banka-mutabakati', icon: Landmark, tone: 'text-emerald-600 bg-emerald-50' },
    { n: bounced, text: 'karşılıksız / protestolu evrak', to: '/cek-senet', icon: ScrollText, tone: 'text-amber-600 bg-amber-50' },
  ].filter((i) => i.n > 0)
  const total = items.reduce((s, i) => s + i.n, 0)

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        aria-label={`Bildirimler (${total})`}
        aria-expanded={open}
      >
        <Bell className="h-5 w-5" />
        {total > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" aria-hidden />}
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-50 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl animate-pop">
          <p className="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-slate-900">Dikkat bekleyenler</p>
          <ul className="p-1.5">
            {items.length === 0 && <li className="px-3 py-6 text-center text-sm text-slate-500">Her şey yolunda 🎉</li>}
            {items.map((it) => (
              <li key={it.to + it.text}>
                <Link to={it.to} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-slate-50">
                  <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${it.tone}`}>
                    <it.icon className="h-4 w-4" aria-hidden />
                  </span>
                  <span className="text-sm text-slate-700">
                    <span className="font-semibold text-slate-900 tabular">{it.n}</span> {it.text}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
