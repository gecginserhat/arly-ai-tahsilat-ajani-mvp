import { useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { buildCallList, buildWaiting, type Waiting } from '../engine/callList'
import { openAmount } from '../engine/invoices'
import { formatDayMonthTR } from '../engine/text'
import type { PilotData } from '../pilot/model'
import { CURRENCIES, dayName, money } from './format'
import { go } from './route'

const LIMIT = 10
const waitText = (w: Waiting, today: string) => w.why === 'itiraz' ? 'İtirazı sonuçlanmadı' : w.why === 'mesaj' ? 'Bugün mesaj gönderdiniz' : w.date === today ? 'Bugün ödeyeceğini söyledi' : `${dayName(w.date!)} için söz verdi`

/** Bugün: kim, ne kadar, neden. Aynı anda tek müşteri açıktır; düğmeler onun altında durur. */
export function Today({ data, today }: { data: PilotData; today: string }) {
  const list = useMemo(() => buildCallList({ ...data, today }), [data, today])
  const waiting = useMemo(() => buildWaiting({ ...data, today }), [data, today])
  const [picked, setPicked] = useState<string | null>(null)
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
          {!next && <button className="main" onClick={() => go('yukle')}>Liste yükle</button>}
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
                    flushSync(() => setPicked(c.customerId))
                    scrollBy(0, el.getBoundingClientRect().top - before)
                  }}>
                    <span className="name">{name(c.customerId)}</span>
                    <span className="sums">{CURRENCIES.filter((x) => c.overdue[x]).map((x) => <span key={x}>{money(c.overdue[x]!, x)}</span>)}</span>
                    <span className="late">{c.maxOverdueDays} gün gecikti</span>
                    <span className="why">{c.reason}</span>
                  </button>
                  {open && (
                    <div className="act">
                      <button className="go" onClick={() => go(`mesaj-${c.customerId}`)}>WhatsApp mesajını hazırla</button>
                      <button className="reply" onClick={() => go(`cevap-${c.customerId}`)}>Cevabını işaretle</button>
                      <button className="more" onClick={() => go(`musteri-${c.customerId}`)}>Faturaları ve notları gör</button>
                    </div>
                  )}
                </li>
              )
            })}
          </ol>
          {list.length > LIMIT && <p className="small end">Vadesi geçmiş {list.length - LIMIT} müşteri daha var. Buradakiler en öncelikli {LIMIT} müşteri.</p>}
        </>
      )}
      {waiting.length > 0 && (
        <details className="waiting"><summary>Bekletilen {waiting.length} müşteri</summary>
          <ul className="rows">
            {waiting.map((w) => <li key={w.customerId}><button className="row" onClick={() => go(`${w.why === 'mesaj' ? 'cevap' : 'musteri'}-${w.customerId}`)}><span><b>{name(w.customerId)}</b><small>{waitText(w, today)}</small></span><small>{w.why === 'mesaj' ? 'Cevap geldi' : 'Aç'}</small></button></li>)}
          </ul>
        </details>
      )}
    </>
  )
}
