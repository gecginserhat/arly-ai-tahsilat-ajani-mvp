import { useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { buildCallList } from '../engine/callList'
import { openAmount } from '../engine/invoices'
import { formatDayMonthTR } from '../engine/text'
import type { PilotData } from '../pilot/model'
import { CURRENCIES, money } from './format'

const LIMIT = 10

/** Bugün: kim, ne kadar, neden. Aynı anda tek müşteri açıktır; düğmeler onun altında durur. */
export function Today({ data, today, onUpload }: { data: PilotData; today: string; onUpload: () => void }) {
  const list = useMemo(() => buildCallList({ ...data, today }), [data, today])
  const [picked, setPicked] = useState<string | null>(null)
  const [tried, setTried] = useState(false)
  const shown = list.slice(0, LIMIT)
  const active = shown.find((c) => c.customerId === picked) ?? shown[0]
  const name = (id: string) => data.customers.find((c) => c.id === id)!.name
  const weekday = new Date(`${today}T12:00:00`).toLocaleDateString('tr-TR', { weekday: 'long' })
  const next = data.invoices.filter((i) => openAmount(i) > 0 && i.dueDate >= today).sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1))[0]

  return (
    <>
      <p className="day">{formatDayMonthTR(today)}, {weekday}</p>
      {!active ? (
        <>
          <h1>Bugün aranacak kimse yok</h1>
          <p className="lead">{next ? `Sıradaki vade ${formatDayMonthTR(next.dueDate)}: ${name(next.customerId)}, ${money(openAmount(next), next.currency)}.` : 'Açık faturanız da yok. Yeni liste geldiğinde yükleyin.'}</p>
          {!next && <button className="main" onClick={onUpload}>Liste yükle</button>}
        </>
      ) : (
        <>
          <h1>Bugün {shown.length} müşteriyi arayın</h1>
          <ol className="today">
            {shown.map((c) => {
              const open = c === active
              return (
                <li key={c.customerId} className={open ? 'open' : ''}>
                  <button className="who" aria-expanded={open} onClick={(e) => {
                    // Üstteki açık müşteri kapanınca dokunulan satır parmağın altından kaymasın
                    const el = e.currentTarget
                    const before = el.getBoundingClientRect().top
                    flushSync(() => { setPicked(c.customerId); setTried(false) })
                    scrollBy(0, el.getBoundingClientRect().top - before)
                  }}>
                    <span className="name">{name(c.customerId)}</span>
                    <span className="sums">{CURRENCIES.filter((x) => c.overdue[x]).map((x) => <span key={x}>{money(c.overdue[x]!, x)}</span>)}</span>
                    <span className="late">{c.maxOverdueDays} gün gecikti</span>
                    <span className="why">{c.reason}</span>
                  </button>
                  {open && (
                    <div className="act">
                      <button className="go" onClick={() => setTried(true)}>WhatsApp mesajını hazırla</button>
                      <button className="more" onClick={() => setTried(true)}>Faturaları ve notları gör</button>
                      {tried && <p role="status">Bu bir tasarım önizlemesi. Düğmeler ekran onaylandıktan sonra çalışacak.</p>}
                    </div>
                  )}
                </li>
              )
            })}
          </ol>
          {list.length > LIMIT && <p className="small end">Vadesi geçmiş {list.length - LIMIT} müşteri daha var. Buradakiler en öncelikli {LIMIT} müşteri.</p>}
        </>
      )}
    </>
  )
}
