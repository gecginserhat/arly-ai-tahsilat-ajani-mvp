import { useMemo, useState } from 'react'
import { addDays } from '../engine/dates'
import { parseTRAmount, type Currency } from '../engine/importer'
import { openAmount } from '../engine/invoices'
import { DISPUTE_REASON_LABEL } from '../engine/replyParser'
import { formatDateTR } from '../engine/text'
import { openTotals } from '../pilot/mergeList'
import type { PilotData } from '../pilot/model'
import { cleanPaste, dueInvoices, readReply, type ReplyRecord } from '../pilot/reply'
import { useStore } from '../pilot/store'
import type { DisputeReason, ReplyLabel } from '../types'
import { CURRENCIES, dayName, money } from './format'
import { back, go } from './route'

const KINDS: [ReplyLabel, string][] = [['odeme_sozu', 'Ödeme sözü'], ['kismi_odeme', 'Kısmi ödeme'], ['itiraz', 'İtiraz ediyor'], ['odendi', 'Ödedim diyor'], ['belirsiz', 'Belirsiz']]
const TRIES = ['Cuma günü yatırırım', 'Yarısını yarın atarım, kalanı ay sonunda', 'cuma günü ödeyemeyeceğim', 'Kolilerin ikisi ezik geldi, önce onu çözelim', 'Muhasebeye ilettim, dönüş yapacağız']

/** Kullanıcının elle değiştirdiği alanlar; metin değişince sıfırlanır */
interface Edits { kind?: ReplyLabel; date?: string; amount?: string; currency?: Currency; invoiceId?: string; reason?: DisputeReason }

const plain = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function Reply({ data, id, today }: { data: PilotData; id: string; today: string }) {
  const saveReply = useStore((s) => s.saveReply)
  const customer = data.customers.find((c) => c.id === id)!
  const [body, setBody] = useState('')
  const [received, setReceived] = useState(today)
  const [edits, setEdits] = useState<Edits>({})
  const edit = (e: Edits) => setEdits((old) => ({ ...old, ...e }))

  const read = useMemo(() => (body.trim() ? readReply(data, id, body, received, today) : null), [data, id, body, received, today])
  const totals = openTotals(dueInvoices(data, id, today))
  const currencies = CURRENCIES.filter((c) => totals[c])
  const open = data.invoices.filter((i) => i.customerId === id && openAmount(i) > 0 && !data.disputes.some((d) => d.invoiceId === i.id && d.status !== 'cozuldu')).sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1))
  const x = read?.extracted ?? {}

  const kind = edits.kind ?? read?.label
  const currency = edits.currency ?? (x.currency && totals[x.currency] ? x.currency : currencies[0])
  const total = (currency && totals[currency]) ?? 0
  const date = edits.date ?? x.date ?? ''
  const found = x.currency === currency ? x.amount : undefined
  const amountText = edits.amount ?? (found ? plain(found) : kind === 'kismi_odeme' || !total ? '' : plain(total))
  const amount = parseTRAmount(amountText)
  const invoiceId = edits.invoiceId ?? read?.invoiceId ?? (open.length === 1 ? open[0].id : '')
  const reason = edits.reason ?? x.disputeReason ?? 'diger'

  const setText = (raw: string) => {
    const clean = cleanPaste(raw, today)
    setBody(clean.body !== raw.trim() ? clean.body : raw)
    if (clean.date) setReceived(clean.date)
    setEdits({})
  }

  const promise = kind === 'odeme_sozu' || kind === 'kismi_odeme'
  const needsAmount = promise || kind === 'odendi'
  const problem = !kind ? 'Cevabı yapıştırın ya da yukarıdan seçin.'
    : kind === 'belirsiz' && !body.trim() ? 'Kaydedilecek bir cevap yok.'
    : needsAmount && !currencies.length ? 'Hatırlatılacak açık fatura yok ya da itiraz sonuçlanmadı.'
    : promise && !date ? 'Ödeme gününü seçin. Yazmadıysa müşteriye sorun.'
    : promise && date < today ? 'Seçtiğiniz gün geçmiş.'
    : needsAmount && !(amount && amount > 0) ? 'Tutarı yazın.'
    : needsAmount && amount! > total + 0.004 ? `Tutar borçtan fazla. En çok ${money(total, currency)}.` : ''

  const save = () => {
    const record: ReplyRecord = promise ? { kind: 'soz', date, amount: amount!, currency: currency! }
      : kind === 'itiraz' ? { kind, invoiceId, reason }
      : kind === 'odendi' ? { kind, amount: amount!, currency: currency! } : { kind: 'belirsiz' }
    saveReply(id, { body, received }, record)
    go('bugun')
  }

  return (
    <>
      <button className="link back" onClick={() => back(`musteri-${id}`)}>‹ Geri</button>
      <h1>{customer.name}</h1>
      <p className="lead">Borcu {currencies.map((c) => money(totals[c]!, c)).join(' + ') || 'şu an hatırlatılmıyor'}</p>

      <label className="field"><span>Gelen cevap</span>
        <textarea rows={3} placeholder="Müşterinin yazdığını buraya yapıştırın" value={body} onChange={(e) => setText(e.target.value)} />
        <small className="wrap">Telefonda konuştuysanız boş bırakıp aşağıdan seçin.</small>
      </label>
      {body.trim() && <label className="field"><span>Ne zaman geldi?</span><input type="date" max={today} value={received} onChange={(e) => { if (e.target.value && e.target.value <= today) { setReceived(e.target.value); setEdits({}) } }} /></label>}
      {data.sample && !body && (
        <details className="tries"><summary>Örnek cevapla dene</summary>{TRIES.map((t) => <button key={t} onClick={() => setText(t)}>{t}</button>)}</details>
      )}

      <fieldset className="tones kinds">
        <legend>{read && !edits.kind ? 'Böyle okundu, doğru mu?' : 'Ne diyor?'}</legend>
        {KINDS.map(([k, name]) => <button key={k} aria-pressed={kind === k} onClick={() => edit({ kind: k, amount: undefined })}>{kind === k && '✓ '}{name}</button>)}
      </fieldset>
      {read?.notes.map((n) => <p key={n} className="note">{n}</p>)}

      {promise && (
        <label className="field"><span>Ödeme günü</span>
          <input type="date" min={today} value={date} onChange={(e) => edit({ date: e.target.value })} />
          <small className="wrap">{date && dayName(date)}{date && x.date === date && x.dateText && `. Mesajda “${x.dateText}” yazıyor`}{date > addDays(today, 60) && '. İki aydan uzak bir gün, kontrol edin'}</small>
        </label>
      )}
      {needsAmount && currencies.length > 0 && (
        <>
          {currencies.length > 1 && (
            <label className="field"><span>Para birimi</span>
              <select value={currency} onChange={(e) => edit({ currency: e.target.value as Currency, amount: undefined })}>{currencies.map((c) => <option key={c} value={c}>{c === 'TRY' ? 'TL' : c}, borç {money(totals[c]!, c)}</option>)}</select>
            </label>
          )}
          <label className="field"><span>{kind === 'odendi' ? 'Gelen tutar' : 'Söz verilen tutar'} ({currency === 'TRY' ? 'TL' : currency})</span>
            <input inputMode="decimal" value={amountText} onChange={(e) => edit({ amount: e.target.value })} />
            <small className="wrap">{found && amount === found && x.amountText ? `Mesajda “${x.amountText}” yazıyor` : amount === total ? 'Borcun tamamı' : ''}</small>
          </label>
        </>
      )}
      {kind === 'itiraz' && (
        <>
          <label className="field"><span>Hangi fatura?</span>
            <select value={invoiceId} onChange={(e) => edit({ invoiceId: e.target.value })}>
              <option value="">Belli değil, hepsi dursun</option>
              {open.map((i) => <option key={i.id} value={i.id}>{i.no && `${i.no}, `}vade {formatDateTR(i.dueDate)}, {money(openAmount(i), i.currency)}</option>)}
            </select>
          </label>
          <label className="field"><span>Sebep</span>
            <select value={reason} onChange={(e) => edit({ reason: e.target.value as DisputeReason })}>{(Object.keys(DISPUTE_REASON_LABEL) as DisputeReason[]).map((r) => <option key={r} value={r}>{DISPUTE_REASON_LABEL[r]}</option>)}</select>
          </label>
        </>
      )}

      {kind && !problem && <p className="note ok">{
        promise ? `${dayName(date)} bitene kadar bu müşteri listeye girmez. Ödeme görünmezse ertesi gün en üste çıkar.`
          : kind === 'itiraz' ? (invoiceId ? 'Bu fatura için hatırlatma durur. İtiraz çözülünce müşteri sayfasından açarsınız.' : 'Bu müşteriye hatırlatma tamamen durur. İtiraz çözülünce müşteri sayfasından açarsınız.')
          : kind === 'odendi' ? 'Önce paranın hesaba geçtiğini kontrol edin. Kaydedince tutar borçtan düşer. Para görünmüyorsa “Belirsiz”i seçin.'
          : 'Yalnız cevap kaydedilir, hatırlatma sürer.'
      }</p>}
      <button className="main" disabled={!!problem} onClick={save}>{promise ? 'Sözü kaydet' : kind === 'itiraz' ? 'İtirazı kaydet' : kind === 'odendi' ? 'Ödeme geldi, kaydet' : 'Kaydet'}</button>
      {problem && <p className="small" role="status">{problem}</p>}
      {read && <p className="small">Cevap, içindeki kelimelere bakılarak okunur ve yanılabilir. Siz kaydetmeden bir şey değişmez.</p>}
    </>
  )
}
