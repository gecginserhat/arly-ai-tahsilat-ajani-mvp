import { useMemo, useState } from 'react'
import { hasBlocking } from '../engine/compliance'
import { isEmail, normalizePhone } from '../engine/phone'
import { TONE_LABEL } from '../engine/templates'
import { now } from '../pilot/clock'
import { draft, issuesFor, mailtoUrl, whatsappUrl } from '../pilot/message'
import type { PilotData } from '../pilot/model'
import { useStore } from '../pilot/store'
import type { ContactChannel, Tone } from '../types'
import { back, go } from './route'

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Eski tarayıcı ya da http: gizli alandan kopyala
    const el = document.createElement('textarea')
    el.value = text
    el.style.position = 'fixed'
    el.style.opacity = '0'
    document.body.append(el)
    el.select()
    const ok = document.execCommand('copy')
    el.remove()
    return ok
  }
}

export function Message({ data, id, today }: { data: PilotData; id: string; today: string }) {
  const openMessage = useStore((s) => s.openMessage)
  const customer = data.customers.find((c) => c.id === id)!
  const [tone, setTone] = useState<Tone>(data.settings.tone)
  const [edited, setEdited] = useState<string | null>(null)
  const [copyError, setCopyError] = useState(false)
  // today: gece yarısı geçilince metindeki gün sayısı yenilenir
  const ready = useMemo(() => draft(data, id, tone, now()), [data, id, tone, today])

  const top = <><button className="link back" onClick={() => back()}>‹ Geri</button><h1>{customer.name}</h1></>
  if (!ready) return <>{top}<p className="lead">Hatırlatılacak açık fatura yok ya da itiraz sonuçlanmadı.</p></>

  const body = edited ?? ready.body
  const issues = issuesFor(data, id, ready.invoiceIds, body, now())
  const blocked = hasBlocking(issues) || !body.trim()
  const phone = normalizePhone(customer.phone)
  const mail = isEmail(customer.email)
  const record = (channel: ContactChannel) => openMessage({ customerId: id, invoiceIds: ready.invoiceIds, channel, body })

  return (
    <>
      {top}
      <p className="lead">Mesajı siz gönderirsiniz. Arly yalnız metni hazırlar.</p>
      {edited === null ? (
        <fieldset className="tones">
          <legend>Mesaj tonu</legend>
          {(Object.keys(TONE_LABEL) as Tone[]).map((t) => <button key={t} aria-pressed={tone === t} onClick={() => setTone(t)}>{tone === t && '✓ '}{TONE_LABEL[t]}</button>)}
        </fieldset>
      ) : <button className="link" onClick={() => setEdited(null)}>Hazır metne dön</button>}
      <label className="field"><span>Mesaj</span>
        <textarea rows={Math.min(18, body.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 38)), 1))} value={body} onChange={(e) => setEdited(e.target.value)} />
      </label>
      {!data.settings.businessName.trim() && <p className="note">Mesajın altında işletme adınız yok. <button className="link" onClick={() => go('ayarlar')}>Ayarlar'da yazın</button></p>}
      {issues.map((i) => <p key={i.code} className={`note ${i.level === 'engel' ? 'bad' : ''}`} role={i.level === 'engel' ? 'alert' : undefined}>{i.level === 'engel' && <b>Bu hâliyle açılamaz. </b>}{i.message}</p>)}

      <div className="send">
        <div className="pair">
          <button disabled={blocked} onClick={async () => { const ok = await copy(body); setCopyError(!ok); if (ok) record('diger') }}>Kopyala</button>
          {mail && !blocked
            ? <a href={mailtoUrl(customer.email, ready.subject, body)} onClick={() => record('email')}>E-postada aç</a>
            : <button disabled>E-postada aç</button>}
        </div>
        {!mail && <p className="small">{customer.email ? 'E-posta adresi geçersiz.' : 'E-posta adresi yok.'}</p>}
        {copyError && <p role="alert">Kopyalanamadı. Metne basılı tutup elle kopyalayın.</p>}
      </div>
      <footer className="send">
        {phone.ok && !blocked
          ? <a className="go" href={whatsappUrl(phone.digits, body)} target="_blank" rel="noopener noreferrer" onClick={() => record('whatsapp')}>WhatsApp'ta aç</a>
          : <button className="go" disabled>WhatsApp'ta aç</button>}
        <p className="small">{blocked ? 'Metin bu hâliyle açılamaz. Sebebi mesajın altında yazıyor.' : phone.ok ? <>{phone.display}{phone.note && <><br />{phone.note}</>}</> : <>{phone.reason} <button className="link" onClick={() => go(`musteri-${id}`)}>Numarayı düzelt</button></>}</p>
      </footer>
    </>
  )
}

const WHERE: Record<ContactChannel, string> = { whatsapp: "WhatsApp'ta açtığınız", email: 'E-postada açtığınız', diger: 'Kopyaladığınız', sms: 'Açtığınız', phone: 'Açtığınız' }

/** Dışarıda açılan mesaj, kullanıcı "evet" demeden gönderilmiş sayılmaz. Uygulama kapanıp açılsa da sorar. */
export function SentQuestion({ data, onSent }: { data: PilotData; onSent: () => void }) {
  const answer = useStore((s) => s.answerPending)
  const p = data.pending
  if (!p) return null
  return (
    <section className="sheet" aria-label="Gönderim sorusu">
      <h2>Gönderdiniz mi?</h2>
      <p>{WHERE[p.channel]} mesaj: {data.customers.find((c) => c.id === p.customerId)?.name}</p>
      <div className="pair">
        <button className="yes" onClick={() => { answer(true); onSent() }}>Evet, gönderdim</button>
        <button onClick={() => answer(false)}>Hayır</button>
      </div>
    </section>
  )
}
