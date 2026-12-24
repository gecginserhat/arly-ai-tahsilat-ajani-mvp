import { useMemo, useState, type ReactNode } from 'react'
import { acceptedRows, checkTotals, IMPORT_FIELDS, missingFields, prepare, validateRows, type ColumnMap, type ImportRow } from '../engine/importer'
import { formatDateTR } from '../engine/text'
import { today } from '../pilot/clock'
import { conflicts, matchCustomers, type Answer, type ApplyReport } from '../pilot/mergeList'
import { baseData, useStore } from '../pilot/store'
import type { Sheet } from '../pilot/readFile'
import { money } from './format'
import { MissingQuestion } from './MissingQuestion'

const MAIN = ['unvan', 'vade', 'kalan', 'tutar', 'odenen']
const OPTIONAL = ['faturaNo', 'faturaTarihi', 'telefon', 'eposta', 'cariKod', 'doviz']
const label = (key: string) => IMPORT_FIELDS.find((f) => f.key === key)!.label
const show = (v: unknown) => (typeof v === 'number' ? v.toLocaleString('tr-TR', { maximumFractionDigits: 4, useGrouping: false }) : String(v ?? ''))

interface Props {
  fileName: string
  sheets: Sheet[]
  onClose: (done: boolean) => void
}

export function ImportFlow({ fileName, sheets, onClose }: Props) {
  // Birden çok sayfa varsa başlığı en iyi tanınan sayfa seçili gelir
  const [sheetNo, setSheetNo] = useState(() => {
    const score = sheets.map((s) => 3 - missingFields(prepare(s.rows).map).length)
    return score.indexOf(Math.max(...score))
  })
  const rows = sheets[sheetNo].rows
  const [setup, setSetup] = useState(() => prepare(rows))
  const [step, setStep] = useState<'sutun' | 'kontrol' | 'sonuc'>('sutun')
  const [keep, setKeep] = useState<ReadonlySet<number>>(new Set())
  const [answers, setAnswers] = useState<Record<string, Answer>>({})
  const [report, setReport] = useState<ApplyReport | null>(null)
  const [all, setAll] = useState(false)
  const store = useStore()

  const { headerRow, map } = setup
  const results = useMemo(() => (missingFields(map).length ? [] : validateRows(rows, map, { headerRow, today: today() })), [rows, map, headerRow])
  const accepted = useMemo(() => acceptedRows(results, keep), [results, keep])
  const totals = useMemo(() => checkTotals(results, accepted), [results, accepted])
  // Uygulandıktan sonra yeniden eşlenmesin; yalnız denetim adımında hesaplanır
  const matching = useMemo(() => (step === 'kontrol' ? matchCustomers(baseData(useStore.getState(), fileName), accepted) : null), [step, accepted, fileName])

  const go = (s: typeof step) => { setStep(s); scrollTo(0, 0) }
  const reset = (next: { headerRow: number; map: ColumnMap }) => { setSetup(next); setKeep(new Set()); setAnswers({}) }

  if (step === 'sutun') {
    const width = Math.max(...rows.map((r) => r.length))
    const firstData = rows.slice(headerRow + 1)
    const sample = (c: number) => show(firstData.find((r) => show(r[c]) !== '')?.[c])
    const missing = missingFields(map)
    const firstFull = rows.findIndex((r) => r.some((c) => c !== ''))
    const field = (key: string) => (
      <label className="field" key={key}>
        <span>{label(key)}</span>
        <select value={map[key] ?? ''} onChange={(e) => {
          const next = { ...map }
          delete next[key]
          if (e.target.value !== '') {
            const col = +e.target.value
            for (const k of Object.keys(next)) if (next[k] === col) delete next[k]
            next[key] = col
          }
          reset({ headerRow, map: next })
        }}>
          <option value="">Yok</option>
          {Array.from({ length: width }, (_, c) => {
            const head = headerRow >= 0 ? show(rows[headerRow][c]) : ''
            const ex = sample(c)
            return head || ex ? <option key={c} value={c}>{head || `${c + 1}. sütun: ${ex.slice(0, 24)}`}</option> : null
          })}
        </select>
        <small>{map[key] !== undefined ? `İlk değer: ${sample(map[key]) || 'boş'}` : ' '}</small>
      </label>
    )
    return (
      <Screen title="Sütunlar doğru mu?" sub={fileName} onBack={() => onClose(false)} back="Vazgeç"
        action={<button className="main" disabled={missing.length > 0} onClick={() => go('kontrol')}>Satırları kontrol et</button>}
        why={missing.length ? `Seçilmesi gereken: ${missing.join(', ')}` : ''}>
        {sheets.length > 1 && (
          <label className="field"><span>Dosyadaki sayfa</span>
            <select value={sheetNo} onChange={(e) => { const n = +e.target.value; setSheetNo(n); reset(prepare(sheets[n].rows)) }}>
              {sheets.map((s, i) => <option key={i} value={i}>{s.name}</option>)}
            </select>
            <small>Yalnız seçtiğiniz sayfa okunur.</small>
          </label>
        )}
        {headerRow < 0 && <p className="note"><b>Başlık satırı bulunamadı.</b> Sütunları içindeki değerlere bakarak tahmin ettim, lütfen kontrol edin.</p>}
        {MAIN.map(field)}
        {map.kalan === undefined && map.tutar !== undefined && (
          <p className="note">{map.odenen !== undefined ? 'Kalan tutar, fatura tutarından ödenen çıkarılarak hesaplanacak.' : <><b>Ödenen sütunu seçilmedi.</b> Fatura tutarının tamamı açık sayılacak.</>}</p>
        )}
        <details><summary>İsteğe bağlı alanlar</summary>{OPTIONAL.map(field)}</details>
        <label className="check">
          <input type="checkbox" checked={headerRow >= 0} onChange={(e) => {
            const detected = prepare(rows)
            reset(e.target.checked ? (detected.headerRow >= 0 ? detected : { headerRow: firstFull, map }) : { headerRow: -1, map })
          }} />
          <span>{headerRow >= 0 ? `Başlık ${headerRow + 1}. satırda` : 'Dosyada başlık satırı var'}</span>
        </label>
      </Screen>
    )
  }

  if (step === 'kontrol' && matching) {
    const bad = results.filter((r) => r.kind === 'hatali')
    const dup = results.filter((r) => r.duplicateOf !== undefined)
    const closed = results.filter((r) => r.kind === 'kapali')
    const warned = accepted.filter((r) => r.warnings.length)
    const skipped = results.filter((r) => r.kind === 'toplam' || r.kind === 'baslik')
    const open = matching.questions.filter((q) => !answers[q.id])
    const clash = new Set(conflicts(matching, answers))
    const why = !accepted.length && !closed.length ? 'Alınabilecek satır yok.' : open.length ? `Cevap bekleyen ${open.length} soru var.` : clash.size ? 'Müşteri cevapları birbiriyle çelişiyor.' : ''
    return (
      <Screen title={`${accepted.length} fatura hazır`} sub={fileName} onBack={() => go('sutun')} back="Sütunlara dön"
        action={<button className="main" disabled={!!why} onClick={() => {
          setReport(store.apply({ rows: results, accepted, answers, fileName }))
          go('sonuc')
        }}>Listeyi onayla</button>} why={why}>
        <div className="big">{totals.currencies.filter((c) => c.accepted).map((c) => <span key={c.currency}>{money(c.accepted, c.currency)}</span>)}</div>
        {totals.warnings.length === 0
          ? <p className="note ok"><b>Toplam tutuyor.</b> {totals.currencies.some((c) => c.declared !== undefined) ? 'Dosyadaki toplam satırıyla aynı.' : 'Dosyadaki bütün tutarlar listeye giriyor.'}</p>
          : <div className="note bad"><b>Toplamı kontrol edin.</b><ul>{totals.warnings.map((w) => <li key={w}>{w}</li>)}</ul></div>}

        {matching.questions.length > 0 && (
          <section className="ask">
            <h2>Aynı müşteri mi?</h2>
            <ul>
              {matching.questions.map((q) => (
                <li key={q.id}>
                  <b>{q.a.name}{q.a.code && ` (${q.a.code})`}</b><span>{q.a.detail}</span>
                  <b>{q.b.name}{q.b.code && ` (${q.b.code})`}</b><span>{q.b.detail}</span>
                  <span className="reason">{q.reason}</span>
                  <div className="pair">
                    {(['ayni', 'farkli'] as const).map((a) => (
                      <button key={a} aria-pressed={answers[q.id] === a} onClick={() => setAnswers({ ...answers, [q.id]: a })}>{answers[q.id] === a && '✓ '}{a === 'ayni' ? 'Aynı müşteri' : 'Farklı'}</button>
                    ))}
                  </div>
                  {clash.has(q.id) && <span className="err">Diğer cevaplarınıza göre bu ikisi aynı müşteri oluyor. Birini düzeltin.</span>}
                </li>
              ))}
            </ul>
            {open.length > 1 && <button className="link" onClick={() => setAnswers({ ...Object.fromEntries(open.map((q) => [q.id, 'farkli' as const])), ...answers })}>Cevaplanmayanların hepsi farklı</button>}
          </section>
        )}

        {bad.length > 0 && <Rows title={`Alınamayan ${bad.length} satır`} rows={bad} text={(r) => r.errors.join('. ')} />}
        {dup.length > 0 && (
          <Rows title={`Tekrar eden ${dup.length} satır`} rows={dup} text={(r) => `${r.duplicateOf}. satırın aynısı. ${keep.has(r.line) ? 'Ayrı fatura olarak eklenecek.' : 'Eklenmeyecek.'}`}
            extra={(r) => <button className="link" onClick={() => { const n = new Set(keep); if (!n.delete(r.line)) n.add(r.line); setKeep(n) }}>{keep.has(r.line) ? 'Ekleme' : 'Bu ayrı bir fatura, ekle'}</button>} />
        )}
        {warned.length > 0 && <Rows title={`Alınan ama göz atılacak ${warned.length} satır`} rows={warned} text={(r) => r.warnings.join('. ')} />}

        <h2>Alınacak faturalar</h2>
        <ul className="rows">
          {accepted.slice(0, all ? undefined : 10).map((r) => (
            <li key={r.line}><span><b>{r.name}</b><small>vade {formatDateTR(r.dueDate)}{r.no && ` · ${r.no}`}</small></span><span className="amt">{money(r.remaining!, r.currency)}</span></li>
          ))}
        </ul>
        {accepted.length > 10 && !all && <button className="link" onClick={() => setAll(true)}>Kalan {accepted.length - 10} faturayı göster</button>}
        {closed.length > 0 && <Rows title={`Kalanı 0 olan ${closed.length} satır`} rows={closed} text={() => 'Ödenmiş görünüyor, listeye eklenmeyecek.'} />}
        {skipped.length > 0 && <Rows title={`Fatura sayılmayan ${skipped.length} satır`} rows={skipped} text={(r) => (r.kind === 'toplam' ? 'Toplam satırı.' : 'Tekrar eden başlık.')} />}
      </Screen>
    )
  }

  if (!report) return null
  const lines = [
    [report.created, 'yeni fatura eklendi'], [report.unchanged, 'fatura değişmedi'], [report.changed, 'faturanın kalanı değişti'],
    [report.closed, 'fatura ödenmiş göründüğü için kapandı'], [report.newCustomers, 'yeni müşteri açıldı'],
    [report.untouched.length, 'kayıtlı faturanın satırı okunamadı, eski hâliyle duruyor'],
  ].filter(([n]) => n) as [number, string][]
  return (
    <Screen title="Liste yüklendi" sub={fileName} action={<button className="main" onClick={() => onClose(true)}>Tamam</button>}>
      <ul className="rows">{lines.map(([n, t]) => <li key={t}><span>{t[0].toLocaleUpperCase('tr-TR') + t.slice(1)}</span><b>{n}</b></li>)}</ul>
      {report.notes.length > 0 && <div className="note"><ul>{report.notes.map((n) => <li key={n}>{n}</li>)}</ul></div>}
      <MissingQuestion ids={report.missing} />
    </Screen>
  )
}

function Rows({ title, rows, text, extra }: { title: string; rows: ImportRow[]; text: (r: ImportRow) => string; extra?: (r: ImportRow) => ReactNode }) {
  return (
    <>
      <h2>{title}</h2>
      <ul className="lines">{rows.map((r) => <li key={r.line}><b>{r.line}. satır: {text(r)}</b><small>{r.raw}</small>{extra?.(r)}</li>)}</ul>
    </>
  )
}

function Screen({ title, sub, back, onBack, action, why, children }: { title: string; sub: string; back?: string; onBack?: () => void; action: ReactNode; why?: string; children: ReactNode }) {
  return (
    <main className="flow">
      {onBack && <button className="link back" onClick={onBack}>‹ {back}</button>}
      <h1>{title}</h1>
      <p className="lead file">{sub}</p>
      {children}
      <footer>{why && <p>{why}</p>}{action}</footer>
    </main>
  )
}
