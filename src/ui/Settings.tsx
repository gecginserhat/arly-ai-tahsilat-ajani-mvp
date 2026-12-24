import { useRef, useState } from 'react'
import { openAmount } from '../engine/invoices'
import { TONE_LABEL } from '../engine/templates'
import { formatDateTR } from '../engine/text'
import { BackupError, parseBackup, type Backup } from '../pilot/backup'
import type { PilotData } from '../pilot/model'
import { useStore } from '../pilot/store'
import type { Tone } from '../types'
import { lastBackup, TakeBackup } from './Backup'
import { go } from './route'

const TONE_HINT: Record<Tone, string> = {
  nazik: 'Ödeme gününü yumuşak bir dille sorar.',
  net: 'Kaç gündür ödenmediğini söyler, ödeme gününü ister.',
  resmi: '“Sayın yetkili” diye başlar, resmi yazı dili kullanır.',
}

const count = (d: PilotData) => `${d.customers.length} müşteri, ${d.invoices.filter((i) => openAmount(i) > 0).length} açık fatura`

export function Settings({ data, empty, today }: { data: PilotData; empty: boolean; today: string }) {
  const { setSettings, restore, clear } = useStore()
  const file = useRef<HTMLInputElement>(null)
  const [found, setFound] = useState<Backup | null>(null)
  const [message, setMessage] = useState('')
  const [asking, setAsking] = useState(false)
  const s = data.settings

  const read = async (f: File) => {
    setFound(null)
    setMessage('')
    try {
      setFound(parseBackup(await f.text()))
    } catch (e) {
      setMessage(e instanceof BackupError ? e.message : 'Dosya okunamadı.')
    }
  }

  return (
    <>
      {empty && <button className="link back" onClick={() => go('bugun')}>‹ Başa dön</button>}
      <h1>Ayarlar</h1>
      <label className="field"><span>İşletme adı</span><input value={s.businessName} autoComplete="organization" onChange={(e) => setSettings({ businessName: e.target.value })} /><small className="wrap">Mesajın sonunda yazar.</small></label>
      <label className="field"><span>İmza</span><input value={s.signature} autoComplete="name" onChange={(e) => setSettings({ signature: e.target.value })} /><small className="wrap">Mesajı yazan kişinin adı. Boş kalabilir.</small></label>
      <fieldset className="tones">
        <legend>Mesaj tonu</legend>
        {(Object.keys(TONE_LABEL) as Tone[]).map((t) => <button key={t} aria-pressed={s.tone === t} onClick={() => setSettings({ tone: t })}>{s.tone === t && '✓ '}{TONE_LABEL[t]}</button>)}
      </fieldset>
      <p className="small">{TONE_HINT[s.tone]} Değişiklikler hemen kaydedilir.</p>

      <h2>Yedek</h2>
      <p>Bilgileriniz yalnız bu cihazda. Telefon değişirse ya da tarayıcı verisi silinirse yedekten geri yüklersiniz.</p>
      <p className="small">{!empty && !data.sample && `${lastBackup(data.backup.at, today)} `}Dosyanın içinde müşteri bilgileri var. Telefon kaybolursa diye bir kopyasını bulut klasörünüze ya da kendi e-postanıza da koyun.</p>
      <TakeBackup data={data} disabled={empty} />
      <button className="second" onClick={() => file.current?.click()}>Yedeği geri yükle</button>
      <input ref={file} type="file" hidden accept=".json,application/json" aria-label="Yedek dosyası" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void read(f) }} />
      {message && <p className="note" role="status">{message}</p>}
      {found && (
        <div className="note bad" role="alert">
          <b>Bu yedek yüklensin mi?</b>
          <p>{found.savedAt && `${formatDateTR(found.savedAt)} ${found.savedAt.slice(11, 16)} tarihli. `}{count(found.data)}.</p>
          {!empty && <p>Şimdi cihazda olan {count(data)} bunun yerine silinir.</p>}
          <div className="pair"><button onClick={() => { restore(found.data); setFound(null); setMessage('Yedek geri yüklendi.') }}>Geri yükle</button><button onClick={() => setFound(null)}>Vazgeç</button></div>
        </div>
      )}

      <h2>Verileriniz nerede?</h2>
      <p>Listeniz, notlarınız ve kayıtlarınız yalnız bu cihazdaki tarayıcıda durur. Sayfa hiçbir yere bağlanıp veri gönderemez, sizi izleyen bir kod da yok.</p>
      <p>WhatsApp'ta ya da e-postada açtığınız mesaj o uygulamaya geçer. Bunu yalnız siz düğmeye basınca yapar.</p>

      <h2>Her şeyi sil</h2>
      <p>Müşteriler, faturalar, notlar, mesaj kayıtları ve ayarlar bu cihazdan silinir.</p>
      {asking ? (
        <div className="note bad" role="alert"><b>Emin misiniz?</b> Yedeğiniz yoksa geri getirilemez.
          <div className="pair"><button onClick={() => { clear(); setAsking(false); go('bugun') }}>Evet, sil</button><button onClick={() => setAsking(false)}>Vazgeç</button></div>
        </div>
      ) : <button className="second" onClick={() => setAsking(true)}>Her şeyi sil</button>}
    </>
  )
}
