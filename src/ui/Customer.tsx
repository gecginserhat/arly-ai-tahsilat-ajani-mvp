import { useState } from 'react'
import { diffDays } from '../engine/dates'
import { openAmount } from '../engine/invoices'
import { isEmail, normalizePhone } from '../engine/phone'
import { evaluatePromise, PROMISE_STATUS_LABEL } from '../engine/promises'
import { DISPUTE_REASON_LABEL } from '../engine/replyParser'
import { formatDateTR } from '../engine/text'
import { openTotals } from '../pilot/mergeList'
import { messageInvoices } from '../pilot/message'
import type { PilotCustomer, PilotData } from '../pilot/model'
import { useStore } from '../pilot/store'
import type { ContactChannel, ISODateTime } from '../types'
import { CURRENCIES, dayName, money } from './format'
import { back, go } from './route'

const CHANNEL: Record<ContactChannel, string> = { whatsapp: 'WhatsApp', email: 'E-posta', sms: 'SMS', phone: 'Telefon', diger: 'Kopyalanan metin' }
const stamp = (at: ISODateTime) => `${formatDateTR(at)} ${at.slice(11, 16)}`

export function Customer({ data, id, today }: { data: PilotData; id: string; today: string }) {
  const { setContact, addNote, removeNote, promisePaid, removePromise, resolveDispute } = useStore()
  const [note, setNote] = useState('')
  const [removing, setRemoving] = useState('')
  const c = data.customers.find((x) => x.id === id)!
  const own = data.invoices.filter((i) => i.customerId === id).sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1))
  const open = own.filter((i) => openAmount(i) > 0)
  const closed = own.filter((i) => openAmount(i) === 0)
  const totals = openTotals(open)
  const promises = data.promises.filter((p) => p.customerId === id).sort((a, b) => (a.promisedDate < b.promisedDate ? 1 : -1))
  const messages = data.messages.filter((m) => m.customerId === id ).sort((a, b) => (a.at < b.at ? 1 : -1))
  const disputes = data.disputes.filter((d) => d.customerId === id && d.status !== 'cozuldu')
  const phone = normalizePhone(c.phone)
  const canWrite = messageInvoices(data, id, today).length > 0
  const due = (date: string) => {
    const n = diffDays(date, today)
    return n > 0 ? `${n} gün gecikti` : n === 0 ? 'vadesi bugün' : `${-n} gün var`
  }

  return (
    <>
      <button className="link back" onClick={() => back('musteriler')}>‹ Geri</button>
      <h1>{c.name}</h1>
      <div className="big">{CURRENCIES.filter((x) => totals[x]).map((x) => <span key={x}>{money(totals[x]!, x)}</span>)}{!open.length && 'Açık borcu yok'}</div>
      {canWrite && <button className="main" onClick={() => go(`mesaj-${id}`)}>Mesaj hazırla</button>}
      {open.length > 0 && <button className="second" onClick={() => go(`cevap-${id}`)}>Cevabı ya da ödemeyi işaretle</button>}

      {disputes.length > 0 && (
        <section className="ask">
          <h2>İtirazı var, hatırlatma durdu</h2>
          <ul>
            {disputes.map((d) => {
              const i = own.find((x) => x.id === d.invoiceId)
              return (
                <li key={d.id}>
                  <b>{DISPUTE_REASON_LABEL[d.reason]}</b>
                  <span>{i ? `${i.no || 'Numarasız fatura'}, ${money(openAmount(i), i.currency)}` : 'Fatura belli değil, müşterinin tamamı durdu'}</span>
                  <small>{formatDateTR(d.openedAt)}</small>
                  <div className="pair one"><button onClick={() => resolveDispute(d.id)}>İtiraz çözüldü</button></div>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <h2>Açık faturalar</h2>
      {open.length ? (
        <ul className="rows">
          {open.map((i) => (
            <li key={i.id}>
              <span><b>{due(i.dueDate)}</b><small>vade {formatDateTR(i.dueDate)}{i.no && ` · ${i.no}`}</small>
                {i.payments.length > 0 && <small>{money(i.amount, i.currency)} idi, bir kısmı ödendi</small>}
                {disputes.some((d) => d.invoiceId === i.id) && <small>İtirazlı, hatırlatılmıyor</small>}
                {i.missingSince && <small>Son listede yok, ödendi mi sorusu bekliyor</small>}</span>
              <span className="amt">{money(openAmount(i), i.currency)}</span>
            </li>
          ))}
        </ul>
      ) : <p className="small">Açık fatura yok.</p>}

      <h2>Ödeme sözleri</h2>
      {promises.length ? (
        <ul className="rows">
          {promises.map((p) => {
            const status = evaluatePromise(p, data.invoices, today)
            const payable = status !== 'tutuldu' && own.some((i) => p.invoiceIds.includes(i.id) && openAmount(i) > 0)
            return (
              <li key={p.id} className="promise">
                <span><b>{dayName(p.promisedDate)}</b><small>{PROMISE_STATUS_LABEL[status]}</small></span>
                <span className="amt">{money(p.amount, own.find((i) => p.invoiceIds.includes(i.id))?.currency)}</span>
                {payable && <div className="pair"><button onClick={() => promisePaid(p.id)}>Ödedi</button><button onClick={() => removePromise(p.id)}>Sözü kaldır</button></div>}
              </li>
            )
          })}
        </ul>
      ) : <p className="small">Kayıtlı söz yok.</p>}

      <h2>Notlar</h2>
      <label className="field"><span className="hide">Yeni not</span><textarea rows={2} placeholder="Örneğin: muhasebeci salı günleri orada" value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <button className="second" disabled={!note.trim()} onClick={() => { addNote(id, note.trim()); setNote('') }}>Notu kaydet</button>
      <ul className="lines">
        {c.notes.map((n) => (
          <li key={n.id}><p className="text">{n.text}</p><small>{stamp(n.at)}</small>
            {removing === n.id
              ? <div className="pair"><button onClick={() => removeNote(id, n.id)}>Notu sil</button><button onClick={() => setRemoving('')}>Vazgeç</button></div>
              : <button className="link" onClick={() => setRemoving(n.id)}>Sil</button>}
          </li>
        ))}
      </ul>

      <h2>Mesajlar</h2>
      {messages.length ? (
        <ul className="lines">
          {messages.map((m) => <li key={m.id}><details><summary>{m.direction === 'gelen' ? `${formatDateTR(m.at)} · Müşteriden gelen` : `${stamp(m.at)} · ${CHANNEL[m.channel]}, siz gönderdiniz`}</summary><p className="text">{m.body || 'Metin kaydı yok.'}</p></details></li>)}
        </ul>
      ) : <p className="small">Kayıtlı mesaj yok.</p>}

      <h2>İletişim</h2>
      <Contact c={c} set={(x) => setContact(id, x)} hint={phone.ok ? `WhatsApp için ${phone.display}. ${phone.note ?? ''}` : phone.reason} />

      {closed.length > 0 && (
        <details><summary>Kapanan {closed.length} fatura</summary>
          <ul className="rows">{closed.map((i) => <li key={i.id}><span>{i.no || 'Numarasız'}<small>vade {formatDateTR(i.dueDate)}</small></span><span className="amt">{money(i.amount, i.currency)}</span></li>)}</ul>
        </details>
      )}
    </>
  )
}

function Contact({ c, set, hint }: { c: PilotCustomer; set: (x: { phone?: string; email?: string }) => void; hint: string }) {
  return (
    <>
      <label className="field"><span>Telefon</span><input type="tel" value={c.phone} onChange={(e) => set({ phone: e.target.value })} /><small className="wrap">{hint}</small></label>
      <label className="field"><span>E-posta</span><input type="email" value={c.email} onChange={(e) => set({ email: e.target.value })} /><small className="wrap">{c.email && !isEmail(c.email) ? 'E-posta adresi geçersiz.' : ''}</small></label>
    </>
  )
}
