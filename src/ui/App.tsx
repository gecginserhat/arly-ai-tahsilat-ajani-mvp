import { useEffect, useMemo, useRef, useState } from 'react'
import { openAmount } from '../engine/invoices'
import { openTotals } from '../pilot/mergeList'
import { today as readToday } from '../pilot/clock'
import { FileError, readFile, type Sheet } from '../pilot/readFile'
import { pickData, useStore } from '../pilot/store'
import { loadSample, SAMPLES } from '../samples'
import { CURRENCIES, money } from './format'
import { ImportFlow } from './ImportFlow'
import { MissingQuestion } from './MissingQuestion'
import { Today } from './Today'

export function App() {
  const store = useStore()
  const { customers, invoices, uploads, saveError, loadError, clear, sample } = store
  const data = useMemo(() => pickData(store), [store])
  const today = useToday()
  const [tab, setTab] = useState<'bugun' | 'liste'>('bugun')
  const [file, setFile] = useState<{ name: string; sheets: Sheet[] } | null>(null)
  const [error, setError] = useState('')
  const [asking, setAsking] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  const open = async (name: string, buf: Promise<ArrayBuffer>) => {
    setError('')
    try {
      const sheets = await readFile(await buf)
      setFile({ name, sheets })
      scrollTo(0, 0)
    } catch (e) {
      setError(e instanceof FileError ? e.message : 'Dosya okunamadı. Başka bir dosyayla deneyin.')
    }
  }

  const totals = useMemo(() => openTotals(invoices), [invoices])
  const list = useMemo(() => customers
    .map((c) => {
      const own = invoices.filter((i) => i.customerId === c.id && openAmount(i) > 0)
      return { c, count: own.length, totals: openTotals(own) }
    })
    .filter((x) => x.count)
    .sort((a, b) => (b.totals.TRY ?? 0) - (a.totals.TRY ?? 0)), [customers, invoices])

  if (file) return <ImportFlow key={file.name} fileName={file.name} sheets={file.sheets} onClose={(done) => { setFile(null); if (done) setTab('bugun'); scrollTo(0, 0) }} />

  const missing = invoices.filter((i) => i.missingSince && openAmount(i) > 0)
  const picker = (
    <>
      <button className="main" onClick={() => input.current?.click()}>{uploads.length ? 'Yeni liste yükle' : 'Dosya seç'}</button>
      <input ref={input} type="file" hidden aria-label="Fatura listesi dosyası" onChange={(e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (f) void open(f.name, f.arrayBuffer())
      }} />
      {error && <p className="note bad" role="alert"><b>Açılamadı.</b> {error}</p>}
    </>
  )

  const show = (t: typeof tab) => { setTab(t); scrollTo(0, 0) }
  return (
    <main className={uploads.length ? 'tabbed' : ''}>
      <p className="brand">Arly Pilot</p>
      {saveError && <p className="note bad" role="alert"><b>Kaydedilemedi.</b> Tarayıcı bu cihaza yazmaya izin vermiyor ya da yer kalmadı. Sayfayı kapatırsanız son değişiklikler kaybolur.</p>}
      {loadError && <p className="note bad" role="alert"><b>Önceki kayıt okunamadı.</b> Silinmedi, bu cihazda ayrı bir yerde duruyor.</p>}

      {sample && <p className="sample"><span>Örnek veri, firmalar uydurma</span> <button className="link" onClick={() => { clear(); show('bugun') }}>Örneği kapat</button></p>}
      {uploads.length > 0 && (
        <nav aria-label="Bölümler">
          <button aria-current={tab === 'bugun' ? 'page' : undefined} onClick={() => show('bugun')}>Bugün</button>
          <button aria-current={tab === 'liste' ? 'page' : undefined} onClick={() => show('liste')}>Liste</button>
        </nav>
      )}

      {uploads.length > 0 && tab === 'bugun' ? <>
        {missing.length > 0 && <p className="note">{missing.length} fatura son listede yok. <button className="link" onClick={() => show('liste')}>Ödendi mi, cevaplayın</button></p>}
        <Today data={data} today={today} onUpload={() => show('liste')} />
      </> : <>
      {uploads.length === 0 ? (
        <>
          <h1>Açık fatura listenizi yükleyin</h1>
          <p className="lead">Excel ya da CSV olabilir. Müşteri adı, vade ve kalan tutar yeterli.</p>
          {picker}
          <p className="small">Dosya bu cihazda okunur ve burada kalır.</p>
          <button className="link" onClick={() => { store.loadSample(); show('bugun') }}>Önce örnek bir günü göster</button>
        </>
      ) : (
        <>
          <h1 className="sum">{CURRENCIES.filter((c) => totals[c]).map((c) => <span key={c}>{money(totals[c]!, c)}</span>)}{!list.length && 'Açık fatura yok'}</h1>
          <p className="lead">{list.length} müşteride açık toplam. Son liste: {uploads[uploads.length - 1].fileName}</p>
          {missing.length > 0 && <MissingQuestion ids={missing.map((i) => i.id)} />}
          {picker}
          <h2>Müşteriler</h2>
          <ul className="rows">
            {list.map(({ c, count, totals: t }) => (
              <li key={c.id}>
                <span><b>{c.name}</b><small>{count} açık fatura{c.phone && ` · ${c.phone}`}</small></span>
                <span className="amt">{CURRENCIES.filter((x) => t[x]).map((x) => <span key={x}>{money(t[x]!, x)}</span>)}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2>Deneme dosyaları</h2>
      <p className="small">Hepsi uydurma. Her birinde gerçek listelerde görülen bir sorun var.</p>
      <ul className="rows">
        {SAMPLES.map((s, i) => (
          <li key={s.file}><button className="row" onClick={() => void open(s.file, loadSample(s.file))}><span>{s.title}</span><small>{i + 1}</small></button></li>
        ))}
      </ul>

      {uploads.length > 0 && (asking ? (
        <div className="note bad"><b>Yüklenen her şey bu cihazdan silinsin mi?</b> Geri alınamaz.
          <div className="pair"><button onClick={() => { clear(); setAsking(false); scrollTo(0, 0) }}>Evet, sil</button><button onClick={() => setAsking(false)}>Vazgeç</button></div>
        </div>
      ) : <button className="link" onClick={() => setAsking(true)}>Yüklenenleri sil, baştan dene</button>)}
      </>}
    </main>
  )
}

/** Uygulama gece açık kalırsa ya da ertesi gün öne gelirse tarih yenilenir */
function useToday() {
  const [day, setDay] = useState(readToday)
  useEffect(() => {
    const refresh = () => setDay(readToday())
    const timer = setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh) }
  }, [])
  return day
}
