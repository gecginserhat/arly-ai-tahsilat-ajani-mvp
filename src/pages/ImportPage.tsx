import { ArrowLeft, ArrowRight, CircleAlert, CircleCheck, Download, FileSpreadsheet, FileUp, Landmark, PlayCircle, ReceiptText, TriangleAlert, Upload } from 'lucide-react'
import { useMemo, useRef, useState, type DragEvent } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { inputCls, tdCls, thCls } from '../components/ui/form'
import { PageHeader } from '../components/ui/PageHeader'
import { Segmented } from '../components/ui/Segmented'
import { IMPORT_SAMPLES } from '../data/importSamples'
import { autoMap, IMPORT_FIELDS, parseCSV, validateRows, type ImportKind } from '../engine/importer'
import { formatDate, formatTL, plural } from '../lib/format'
import { todayISO } from '../store/selectors'
import { toast } from '../store/toast'
import { useStore, type ImportedBankTx, type ImportedInvoice } from '../store/useStore'

type Step = 1 | 2 | 3 | 4
const STEPS = ['Dosya', 'Sütun eşleştirme', 'Önizleme', 'Sonuç']

interface Loaded {
  name: string
  headers: string[]
  rows: string[][]
}

export default function ImportPage() {
  const [kind, setKind] = useState<ImportKind>('fatura')
  const [step, setStep] = useState<Step>(1)
  const [file, setFile] = useState<Loaded | null>(null)
  const [map, setMap] = useState<Record<string, number>>({})
  const [onlyErrors, setOnlyErrors] = useState(false)
  const [result, setResult] = useState<string[]>([])
  const [dragging, setDragging] = useState(false)
  const [fileError, setFileError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const invoices = useStore((s) => s.invoices)

  const load = (name: string, text: string, k = kind) => loadRows(name, parseCSV(text), k)

  const loadRows = (name: string, all: string[][], k = kind) => {
    if (all.length < 2) {
      setFileError('Dosyada başlık satırı ve en az bir veri satırı bulunamadı.')
      return
    }
    setFileError('')
    setFile({ name, headers: all[0], rows: all.slice(1) })
    setMap(autoMap(all[0], k))
    setStep(2)
  }

  const readFile = async (f: File) => {
    const buf = await f.arrayBuffer()
    if (/\.xlsx?$/i.test(f.name)) {
      try {
        const { readSpreadsheet } = await import('../lib/xlsx')
        const { sheet, rows } = await readSpreadsheet(buf)
        loadRows(sheet ? `${f.name} · ${sheet}` : f.name, rows)
      } catch {
        setFileError('Excel dosyası okunamadı. Dosya şifreli ya da bozuk olabilir; Excel\'de "CSV (noktalı virgülle ayrılmış)" olarak kaydedip tekrar deneyin.')
      }
      return
    }
    // Önce UTF-8 dene; bozuk karakter çıkarsa eski Türkçe Windows kodlamasıyla oku
    let text = new TextDecoder('utf-8').decode(buf)
    if (text.includes('\ufffd')) text = new TextDecoder('windows-1254').decode(buf)
    load(f.name, text)
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    const f = e.dataTransfer.files[0]
    if (f) void readFile(f)
  }

  const fields = IMPORT_FIELDS[kind]
  const missing = fields.filter((f) => f.required && map[f.key] === undefined)
  const results = useMemo(
    () => (file && step >= 3 ? validateRows(file.rows, map, kind, { existingInvoiceNos: new Set(invoices.map((i) => i.no)) }) : []),
    [file, step, map, kind, invoices],
  )
  const ok = results.filter((r) => !r.errors.length && !r.warnings.length)
  const warn = results.filter((r) => !r.errors.length && r.warnings.length)
  const bad = results.filter((r) => r.errors.length)
  const importable = ok

  const doImport = () => {
    const st = useStore.getState()
    const source = file!.name
    if (kind === 'fatura') {
      const rows = importable.map((r) => r.parsed as unknown as ImportedInvoice)
      const res = st.importInvoices(rows, source)
      setResult([`${plural(res.invoices, 'fatura')} eklendi`, res.customers ? `${plural(res.customers, 'yeni müşteri kartı')} açıldı (iletişim bilgilerini tamamlayın)` : '', res.skipped ? `${res.skipped} kayıt zaten vardı, atlandı` : ''].filter(Boolean))
      toast('İçe aktarma tamamlandı', `${plural(res.invoices, 'fatura')} eklendi.`)
    } else {
      const rows = importable.map((r) => ({ tarih: r.parsed!.tarih, tutar: r.parsed!.tutar, aciklama: r.parsed!.aciklama, gonderen: r.parsed!.gonderen }) as ImportedBankTx)
      const n = st.importBankTransactions(rows, source)
      setResult([`${plural(n, 'banka hareketi')} eklendi; ajan eşleştirme önerilerini hazırladı`])
      toast('Ekstre içe aktarıldı', 'Banka mutabakatı ekranında eşleştirme önerileri sizi bekliyor.')
    }
    setStep(4)
  }

  const reset = () => {
    setStep(1)
    setFile(null)
    setMap({})
    setResult([])
    setOnlyErrors(false)
  }

  const downloadSample = (id: string) => {
    const s = IMPORT_SAMPLES.find((x) => x.id === id)!
    const blob = new Blob(['\ufeff' + s.build(todayISO())], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = s.filename
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  return (
    <div className="space-y-5">
      <PageHeader title="İçe aktarma" description="ERP ya da ön muhasebe programınızdan aldığınız fatura listesini veya banka ekstresini yükleyin. Sütunlar otomatik eşleştirilir; içe aktarmadan önce her satırı kontrol edersiniz. Gerçek ERP bağlantısı bu demoda yoktur." />

      <ol className="flex items-center gap-2 overflow-x-auto text-sm scrollbar-thin" aria-label="Adımlar">
        {STEPS.map((label, i) => {
          const n = (i + 1) as Step
          const done = step > n
          const active = step === n
          return (
            <li key={label} className="flex shrink-0 items-center gap-2">
              <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${done ? 'bg-emerald-500 text-white' : active ? 'bg-brand-600 text-white shadow-md shadow-brand-500/30' : 'bg-slate-200 text-slate-500'}`}>{done ? <CircleCheck className="h-4 w-4" /> : n}</span>
              <span className={active ? 'font-semibold text-slate-900' : 'text-slate-500'}>{label}</span>
              {i < STEPS.length - 1 && <span className="mx-1 h-px w-6 bg-slate-300 sm:w-10" aria-hidden />}
            </li>
          )
        })}
      </ol>

      {step === 1 && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
          <Card title="Ne yüklüyorsunuz?" icon={FileUp}>
            <Segmented value={kind} onChange={(k) => { setKind(k); setFileError('') }} ariaLabel="Veri türü" options={[{ value: 'fatura', label: 'Fatura / cari hareket listesi' }, { value: 'banka', label: 'Banka ekstresi' }]} />
            <div
              onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={`mt-4 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition ${dragging ? 'border-brand-400 bg-brand-50' : 'border-slate-300 bg-slate-50/60'}`}
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-accent-400 to-brand-600 text-white shadow-lg shadow-brand-500/30"><Upload className="h-6 w-6" /></span>
              <p className="mt-4 font-semibold text-slate-800">Dosyayı buraya sürükleyin</p>
              <p className="mt-1 text-sm text-slate-500">Excel (.xlsx) ya da CSV / TXT · noktalı virgül, virgül ya da sekme ayraçlı · UTF-8 veya Windows-1254</p>
              <Button variant="primary" icon={FileSpreadsheet} className="mt-4" onClick={() => inputRef.current?.click()}>Dosya seç</Button>
              <input ref={inputRef} type="file" accept=".csv,.txt,.tsv,.xlsx,.xls" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void readFile(f); e.target.value = '' }} />
            </div>
            {fileError && <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />{fileError}</p>}
          </Card>

          <Card title="Örnek dosyalarla deneyin" subtitle="Sütun adları yaygın programlara benzer; firmalar hayalidir" icon={PlayCircle}>
            <ul className="space-y-2.5">
              {IMPORT_SAMPLES.filter((s) => s.kind === kind).map((s) => (
                <li key={s.id} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">{s.kind === 'banka' ? <Landmark className="h-4 w-4" /> : <ReceiptText className="h-4 w-4" />}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-800">{s.label}</p>
                      <p className="text-[11px] text-slate-500">{s.hint}</p>
                    </div>
                  </div>
                  <div className="mt-2.5 flex gap-2">
                    <Button size="sm" variant="secondary" icon={PlayCircle} onClick={() => load(s.filename, s.build(todayISO()))}>Bununla dene</Button>
                    <Button size="sm" variant="ghost" icon={Download} onClick={() => downloadSample(s.id)}>İndir</Button>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      {step === 2 && file && (
        <Card title="Sütunları eşleştirin" subtitle={`${file.name} · ${plural(file.rows.length, 'satır')} · ${file.headers.length} sütun`} icon={FileSpreadsheet}>
          <p className="mb-4 rounded-xl bg-accent-50 p-3 text-sm text-accent-700">Ajan başlıkları otomatik eşleştirdi. Kontrol edin; yanlış olanı değiştirin. <b>*</b> ile işaretli alanlar zorunlu.</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-slate-50/70"><tr><th className={thCls}>Arly alanı</th><th className={thCls}>Dosyadaki sütun</th><th className={thCls}>İlk satırdaki değer</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {fields.map((f) => (
                  <tr key={f.key}>
                    <td className={`${tdCls} font-medium text-slate-800`}>{f.label}{f.required && <span className="text-rose-500"> *</span>}</td>
                    <td className={tdCls}>
                      <select value={map[f.key] ?? ''} onChange={(e) => setMap((m) => { const n = { ...m }; if (e.target.value === '') delete n[f.key]; else n[f.key] = +e.target.value; return n })} className={`${inputCls} ${f.required && map[f.key] === undefined ? 'border-rose-300' : ''}`} aria-label={`${f.label} sütunu`}>
                        <option value="">— eşleştirme yok —</option>
                        {file.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                      </select>
                    </td>
                    <td className={`${tdCls} max-w-[260px] truncate font-mono text-xs text-slate-500`}>{map[f.key] !== undefined ? file.rows[0][map[f.key]] : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <Button variant="ghost" icon={ArrowLeft} onClick={reset}>Başka dosya</Button>
            <div className="flex items-center gap-3">
              {missing.length > 0 && <span className="text-xs text-rose-600">Eksik: {missing.map((m) => m.label).join(', ')}</span>}
              <Button variant="primary" iconRight={ArrowRight} disabled={missing.length > 0} onClick={() => setStep(3)}>Önizle ve doğrula</Button>
            </div>
          </div>
        </Card>
      )}

      {step === 3 && file && (
        <Card flush>
          <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              <Badge tone="success" icon={CircleCheck}>{ok.length} satır hazır</Badge>
              {warn.length > 0 && <Badge tone="warning" icon={TriangleAlert}>{warn.length} uyarı (atlanacak)</Badge>}
              {bad.length > 0 && <Badge tone="danger" icon={CircleAlert}>{bad.length} hatalı (atlanacak)</Badge>}
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" className="accent-brand-600" checked={onlyErrors} onChange={(e) => setOnlyErrors(e.target.checked)} /> Yalnız sorunlu satırlar</label>
          </div>
          <div className="max-h-[480px] overflow-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="sticky top-0 bg-slate-50"><tr>
                <th className={thCls}>Satır</th>
                <th className={thCls}>Kontrol</th>
                {fields.filter((f) => map[f.key] !== undefined).map((f) => <th key={f.key} className={thCls}>{f.label}</th>)}
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {results.filter((r) => !onlyErrors || r.errors.length || r.warnings.length).map((r) => (
                  <tr key={r.line} className={r.errors.length ? 'bg-rose-50/50' : r.warnings.length ? 'bg-amber-50/50' : ''}>
                    <td className={`${tdCls} tabular text-xs text-slate-400`}>{r.line}</td>
                    <td className={`${tdCls} min-w-[180px] text-xs`}>
                      {r.errors.map((e) => <p key={e} className="text-rose-700">{e}</p>)}
                      {r.warnings.map((w) => <p key={w} className="text-amber-700">{w}</p>)}
                      {!r.errors.length && !r.warnings.length && <span className="inline-flex items-center gap-1 text-emerald-700"><CircleCheck className="h-3.5 w-3.5" /> Hazır</span>}
                    </td>
                    {fields.filter((f) => map[f.key] !== undefined).map((f) => {
                      const v = r.parsed?.[f.key]
                      const shown = typeof v === 'number' ? formatTL(v) : typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? formatDate(v) : r.values[f.key]
                      return <td key={f.key} className={`${tdCls} max-w-[200px] truncate ${typeof v === 'number' ? 'text-right tabular' : ''}`} title={r.values[f.key]}>{shown || <span className="text-slate-300">—</span>}</td>
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 p-4">
            <Button variant="ghost" icon={ArrowLeft} onClick={() => setStep(2)}>Eşleştirmeye dön</Button>
            <Button variant="success" icon={Upload} disabled={!importable.length} onClick={doImport}>{importable.length} satırı içe aktar</Button>
          </div>
        </Card>
      )}

      {step === 4 && (
        <Card>
          <div className="flex flex-col items-center py-8 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 animate-pop"><CircleCheck className="h-7 w-7" /></span>
            <h2 className="mt-4 text-lg font-semibold text-slate-900">İçe aktarma tamamlandı</h2>
            <ul className="mt-2 space-y-1 text-sm text-slate-600">{result.map((r) => <li key={r}>{r}</li>)}</ul>
            <p className="mt-2 text-xs text-slate-400">İşlem denetim kaydına yazıldı.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <Link to={kind === 'banka' ? '/banka-mutabakati' : '/faturalar'}><Button variant="primary" iconRight={ArrowRight}>{kind === 'banka' ? 'Banka mutabakatına git' : 'Faturalara git'}</Button></Link>
              <Button variant="secondary" onClick={reset}>Yeni dosya yükle</Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  )
}
