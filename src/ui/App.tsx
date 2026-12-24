import { useEffect, useMemo, useRef, useState } from 'react'
import { openAmount } from '../engine/invoices'
import { formatDateTR } from '../engine/text'
import { today as readToday } from '../pilot/clock'
import { FileError, readFile, type Sheet } from '../pilot/readFile'
import { pickData, useStore } from '../pilot/store'
import { loadSample, SAMPLES } from '../samples'
import { BackupReminder } from './Backup'
import { Customer } from './Customer'
import { Customers } from './Customers'
import { ImportFlow } from './ImportFlow'
import { Message, SentQuestion } from './Message'
import { MissingQuestion } from './MissingQuestion'
import { Reply } from './Reply'
import { back, go, useRoute, type Page } from './route'
import { Settings } from './Settings'
import { Today } from './Today'

const TABS: [Page, string][] = [['bugun', 'Bugün'], ['musteriler', 'Müşteriler'], ['yukle', 'Liste yükle'], ['ayarlar', 'Ayarlar']]

export function App() {
  const store = useStore()
  const data = useMemo(() => pickData(store), [store])
  const today = useToday()
  const route = useRoute()
  const [file, setFile] = useState<{ name: string; sheets: Sheet[] } | null>(null)

  const empty = !data.uploads.length
  const known = data.customers.some((c) => c.id === route.id)
  const page: Page = ['musteri', 'mesaj', 'cevap'].includes(route.page) && !known ? 'bugun' : route.page

  if (page === 'dosya' && file) return <ImportFlow key={file.name} fileName={file.name} sheets={file.sheets} onClose={(done) => { if (done) go('bugun'); else back('yukle') }} />

  const missing = data.invoices.filter((i) => i.missingSince && openAmount(i) > 0)
  const upload = <Upload first={empty} onFile={(f) => { setFile(f); go('dosya') }} />
  const landing = empty && page !== 'ayarlar'

  return (
    <main className="tabbed">
      <p className="brand">Arly Pilot</p>
      {store.saveError && <p className="note bad" role="alert"><b>Kaydedilemedi.</b> Tarayıcı bu cihaza yazmaya izin vermiyor ya da yer kalmadı. Sayfayı kapatırsanız son değişiklikler kaybolur.</p>}
      {store.loadError && <p className="note bad" role="alert"><b>Önceki kayıt okunamadı.</b> Silinmedi, bu cihazda ayrı bir yerde duruyor.</p>}
      {data.sample && <p className="sample"><span>Örnek veri, firmalar uydurma</span> <button className="link" onClick={() => { store.closeSample(); go('bugun') }}>Örneği kapat</button></p>}

      {store.undo && <p className="note ok undo" role="status"><span>{store.undo.text}</span> <button className="link" onClick={store.undoLast}>Geri al</button> <button className="link" onClick={store.closeUndo}>Kapat</button></p>}

      {landing ? (
        <>
          <h1>Açık fatura listenizi yükleyin</h1>
          <p className="lead">Excel ya da CSV olabilir. Müşteri adı, vade ve kalan tutar yeterli.</p>
          {upload}
          <p className="small">Dosya bu cihazda okunur ve burada kalır.</p>
          <button className="second" onClick={() => { store.loadSample(); go('bugun') }}>Önce örnek bir günü göster</button>
          <button className="link" onClick={() => go('ayarlar')}>Yedekten geri yükle</button>
          <Samples onFile={(f) => { setFile(f); go('dosya') }} />
        </>
      ) : page === 'musteriler' ? <Customers data={data} />
        : page === 'musteri' ? <Customer key={route.id} data={data} id={route.id} today={today} />
        : page === 'mesaj' ? <Message key={route.id} data={data} id={route.id} today={today} />
        : page === 'cevap' ? <Reply key={route.id} data={data} id={route.id} today={today} />
        : page === 'ayarlar' ? <Settings data={data} empty={empty} today={today} />
        : page === 'yukle' || page === 'dosya' ? (
          <>
            <h1>Liste yükle</h1>
            <p className="lead">Son liste: {data.uploads[data.uploads.length - 1].fileName}, {formatDateTR(data.uploads[data.uploads.length - 1].at)}</p>
            {data.sample && <p className="note">Kendi listenizi onaylayınca örnek veri silinir.</p>}
            {upload}
            <p className="small">Yeni listede olmayan fatura silinmez, ödenip ödenmediği sorulur. Notlar ve sözler kalır.</p>
            {missing.length > 0 && <MissingQuestion ids={missing.map((i) => i.id)} />}
            <Samples onFile={(f) => { setFile(f); go('dosya') }} />
          </>
        ) : (
          <>
            {missing.length > 0 && <p className="note">{missing.length} fatura son listede yok. <button className="link" onClick={() => go('yukle')}>Ödendi mi, cevaplayın</button></p>}
            <BackupReminder data={data} today={today} />
            <Today data={data} today={today} />
          </>
        )}

      {data.pending
        ? <SentQuestion data={data} onSent={() => { if (page === 'mesaj') go('bugun') }} />
        : !empty && page !== 'mesaj' && (
          <nav aria-label="Bölümler">
            {TABS.map(([p, name]) => <button key={p} aria-current={page === p ? 'page' : undefined} onClick={() => go(p)}>{name}</button>)}
          </nav>
        )}
    </main>
  )
}

type OnFile = (f: { name: string; sheets: Sheet[] }) => void

function useOpen(onFile: OnFile) {
  const [error, setError] = useState('')
  const open = async (name: string, buf: Promise<ArrayBuffer>) => {
    setError('')
    try {
      onFile({ name, sheets: await readFile(await buf) })
    } catch (e) {
      setError(e instanceof FileError ? e.message : 'Dosya okunamadı. Başka bir dosyayla deneyin.')
    }
  }
  return { open, error: error && <p className="note bad" role="alert"><b>Açılamadı.</b> {error}</p> }
}

function Upload({ first, onFile }: { first: boolean; onFile: OnFile }) {
  const input = useRef<HTMLInputElement>(null)
  const { open, error } = useOpen(onFile)
  return (
    <>
      <button className="main" onClick={() => input.current?.click()}>{first ? 'Dosya seç' : 'Yeni liste seç'}</button>
      <input ref={input} type="file" hidden aria-label="Fatura listesi dosyası" onChange={(e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (f) void open(f.name, f.arrayBuffer())
      }} />
      {error}
    </>
  )
}

function Samples({ onFile }: { onFile: OnFile }) {
  const { open, error } = useOpen(onFile)
  return (
    <details className="samples"><summary>Sorunlu deneme dosyaları</summary>
      <p className="small">Hepsi uydurma. Her birinde gerçek listelerde görülen bir sorun var.</p>
      {error}
      <ul className="rows">
        {SAMPLES.map((s, i) => <li key={s.file}><button className="row" onClick={() => void open(s.file, loadSample(s.file))}><span>{s.title}</span><small>{i + 1}</small></button></li>)}
      </ul>
    </details>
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
