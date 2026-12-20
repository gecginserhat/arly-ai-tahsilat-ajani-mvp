import { ArrowRightLeft, Banknote, Ban, CheckCheck, ChevronDown, CircleCheck, Landmark, Link2, ListChecks, Search, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ConfidenceMeter } from '../components/domain/indicators'
import { CustomerSelect, InvoicePicker } from '../components/domain/pickers'
import { Badge, type BadgeTone } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { StatBox, tdCls, thCls } from '../components/ui/form'
import { Modal } from '../components/ui/Modal'
import { PageHeader } from '../components/ui/PageHeader'
import { Segmented } from '../components/ui/Segmented'
import { MATCH_LEVEL_LABEL, matchLevel, suggestMatches, type MatchCandidate, type MatchLevel } from '../engine/bankMatch'
import { openAmount, round2 } from '../engine/invoices'
import { formatDate, formatTL, formatTLCompact, plural } from '../lib/format'
import { todayISO, useCustomerMap, useInvoiceMap } from '../store/selectors'
import { toast } from '../store/toast'
import { describeOutcomes, type MatchOutcome } from '../engine/reconcile'
import { useStore } from '../store/useStore'
import type { BankTransaction } from '../types'

type Tab = 'eslesmedi' | 'eslesti' | 'yok_sayildi'
const LEVEL_TONE: Record<MatchLevel, BadgeTone> = { yuksek: 'success', orta: 'warning', dusuk: 'neutral' }

export default function BankReconciliationPage() {
  const txs = useStore((s) => s.bankTransactions)
  const invoices = useStore((s) => s.invoices)
  const customers = useStore((s) => s.customers)
  const audit = useStore((s) => s.audit)
  const [tab, setTab] = useState<Tab>('eslesmedi')
  const [bulkOpen, setBulkOpen] = useState(false)
  // ?hareket=<id> ile gelinirse o hareket vurgulanır ve görünür alana kaydırılır
  const [params] = useSearchParams()
  const linked = params.get('hareket') ?? undefined
  useEffect(() => {
    if (!linked) return
    const t = window.setTimeout(() => document.querySelector(`[data-tx="${linked}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 200)
    return () => window.clearTimeout(t)
  }, [linked])
  const [manual, setManual] = useState<{ tx: BankTransaction; suggestion?: MatchCandidate } | null>(null)
  const today = todayISO()

  const unmatched = useMemo(() => txs.filter((t) => t.status === 'eslesmedi').sort((a, b) => (a.date < b.date ? 1 : -1)), [txs])
  const suggestions = useMemo(() => new Map(unmatched.map((t) => [t.id, suggestMatches(t, invoices, customers)])), [unmatched, invoices, customers])
  const highConfidence = unmatched.filter((t) => {
    const best = suggestions.get(t.id)?.[0]
    return best && matchLevel(best.confidence) === 'yuksek'
  })
  const matchedToday = audit.filter((a) => a.action === 'Banka hareketi eşleştirildi' && a.at.startsWith(today)).length
  const last30 = txs.filter((t) => t.status === 'eslesti' && t.date >= today.slice(0, 8) + '01')

  const list = tab === 'eslesmedi' ? unmatched : txs.filter((t) => t.status === tab).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 60)

  return (
    <div className="space-y-5">
      <PageHeader
        title="Banka mutabakatı"
        description="Bankaya düşen tahsilatları açık faturalarla eşleştirin. Ajan tutar, açıklamadaki fatura numarası ve gönderen unvanına bakarak öneri yapar; eşleştirmeyi siz onaylarsınız. Banka bağlantısı bu demoda simülasyondur."
        badge={<Badge tone="neutral" icon={Landmark}>Halkbank · simülasyon</Badge>}
        actions={
          highConfidence.length > 0 && (
            <Button variant="primary" icon={CheckCheck} onClick={() => setBulkOpen(true)}>
              Yüksek güvenli {highConfidence.length} öneriyi onayla
            </Button>
          )
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 stagger">
        <StatBox icon={ArrowRightLeft} tone="amber" label="Eşleşmeyen hareket" value={unmatched.length} hint={formatTL(unmatched.reduce((s, t) => s + t.amount, 0))} />
        <StatBox icon={Sparkles} tone="accent" label="Yüksek güvenli öneri" value={highConfidence.length} hint="tek tıkla onaylanabilir" />
        <StatBox icon={CircleCheck} tone="emerald" label="Bugün eşleştirilen" value={matchedToday} hint="sizin onayınızla" />
        <StatBox icon={Banknote} tone="brand" label="Bu ay eşleşen tahsilat" value={formatTLCompact(last30.reduce((s, t) => s + t.amount, 0))} hint={plural(last30.length, 'hareket')} />
      </div>

      <Segmented
        value={tab}
        onChange={setTab}
        ariaLabel="Hareket durumu"
        options={[
          { value: 'eslesmedi', label: 'Bekleyen', count: unmatched.length },
          { value: 'eslesti', label: 'Eşleşen', count: txs.filter((t) => t.status === 'eslesti').length },
          { value: 'yok_sayildi', label: 'Yok sayılan', count: txs.filter((t) => t.status === 'yok_sayildi').length },
        ]}
      />

      {tab === 'eslesmedi' ? (
        unmatched.length === 0 ? (
          <Card><EmptyState icon={CheckCheck} title="Tüm banka hareketleri eşleşti" description="Yeni hareket geldiğinde ajan öneriyi burada hazırlar." /></Card>
        ) : (
          <div className="space-y-3 stagger">
            {unmatched.map((tx, i) => (
              <TxCard key={tx.id} highlight={tx.id === linked} tour={i === 0 ? 'banka' : undefined} tx={tx} suggestions={suggestions.get(tx.id) ?? []} onManual={(suggestion) => setManual({ tx, suggestion })} />
            ))}
          </div>
        )
      ) : (
        <HistoryTable txs={list} />
      )}

      {bulkOpen && <BulkModal txs={highConfidence} suggestions={suggestions} onClose={() => setBulkOpen(false)} />}
      {manual && <ManualMatchModal tx={manual.tx} suggestion={manual.suggestion} onClose={() => setManual(null)} />}
    </div>
  )
}

function TxHeader({ tx }: { tx: BankTransaction }) {
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <span>{formatDate(tx.date)}</span>
        <span>·</span>
        <span>{tx.bank}</span>
      </div>
      <p className="mt-0.5 truncate font-semibold text-slate-900">{tx.senderName}</p>
      <p className="mt-1 truncate rounded-md bg-slate-50 px-2 py-1 font-mono text-[11.5px] text-slate-600" title={tx.description}>{tx.description}</p>
    </div>
  )
}

function SuggestionBlock({ s, primary }: { s: MatchCandidate; primary?: boolean }) {
  const customers = useCustomerMap()
  const invoices = useInvoiceMap()
  const level = matchLevel(s.confidence)
  const invs = s.invoiceIds.map((id) => invoices.get(id)!).filter(Boolean)
  return (
    <div className={primary ? '' : 'rounded-lg border border-slate-200 p-3'}>
      <div className="flex flex-wrap items-center gap-2">
        <Link to={`/musteriler/${s.customerId}`} className="font-medium text-slate-900 hover:text-brand-700">{customers.get(s.customerId)?.shortName}</Link>
        <Badge tone={LEVEL_TONE[level]} dot>{MATCH_LEVEL_LABEL[level]}</Badge>
        <ConfidenceMeter value={s.confidence} />
      </div>
      <p className="mt-1 text-xs text-slate-600">
        {invs.map((i) => `${i.no} (${formatTL(openAmount(i))})`).join(' + ')}
      </p>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {s.reasons.map((r) => <li key={r} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">{r}</li>)}
      </ul>
    </div>
  )
}

function TxCard({ tx, suggestions, onManual, tour, highlight }: { tx: BankTransaction; suggestions: MatchCandidate[]; onManual: (s?: MatchCandidate) => void; tour?: string; highlight?: boolean }) {
  const [showAlt, setShowAlt] = useState(false)
  const invoices = useInvoiceMap()
  const best = suggestions[0]
  const actions = useStore.getState()
  const confirm = (s: MatchCandidate) => {
    const total = s.invoiceIds.reduce((sum, id) => sum + openAmount(invoices.get(id)!), 0)
    actions.matchBankTx(tx.id, s.invoiceIds)
    if (tx.amount < total - 0.01) toast('Kısmi ödeme olarak işlendi', `Kalan ${formatTL(round2(total - tx.amount))} açık bakiye olarak duruyor.`, 'bilgi')
  }
  return (
    <article data-tour={tour} data-tx={tx.id} className={`rounded-2xl border bg-white p-4 shadow-[0_1px_2px_rgba(21,10,53,0.04)] transition hover:shadow-md ${highlight ? 'border-brand-400 ring-2 ring-brand-300' : 'border-slate-200/80'}`}>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)_auto] lg:items-start">
        <div className="flex min-w-0 items-start justify-between gap-3 lg:block">
          <TxHeader tx={tx} />
          <p className="shrink-0 text-lg font-bold tabular text-emerald-700 lg:mt-2">+{formatTL(tx.amount)}</p>
        </div>
        <div className="min-w-0 border-t border-slate-100 pt-3 lg:border-l lg:border-t-0 lg:pl-4 lg:pt-0">
          <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-accent-700"><Sparkles className="h-3.5 w-3.5" /> Ajanın önerisi</p>
          {best ? <SuggestionBlock s={best} primary /> : <p className="text-sm text-slate-500">Uygun fatura bulunamadı. Gönderen müşteri değil olabilir (ör. banka iadesi) ya da elle eşleştirme gerekir.</p>}
          {suggestions.length > 1 && (
            <button type="button" onClick={() => setShowAlt((v) => !v)} className="mt-2 flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline" aria-expanded={showAlt}>
              <ChevronDown className={`h-3.5 w-3.5 transition ${showAlt ? 'rotate-180' : ''}`} /> Diğer {suggestions.length - 1} öneri
            </button>
          )}
          {showAlt && (
            <div className="mt-2 space-y-2 animate-enter">
              {suggestions.slice(1).map((s) => (
                <div key={s.invoiceIds.join()} className="flex flex-col gap-2 sm:flex-row sm:items-start">
                  <div className="flex-1"><SuggestionBlock s={s} /></div>
                  <Button size="sm" variant="secondary" icon={Link2} onClick={() => confirm(s)}>Bununla eşleştir</Button>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2 lg:w-44 lg:flex-col">
          {best && <Button variant="success" icon={CircleCheck} onClick={() => confirm(best)} className="lg:w-full">Eşleştir</Button>}
          <Button variant="secondary" icon={ListChecks} onClick={() => onManual(best)} className="lg:w-full">Elle eşleştir</Button>
          <Button variant="ghost" icon={Ban} onClick={() => { actions.ignoreBankTx(tx.id); toast('Hareket yok sayıldı', 'Tahsilat dışı hareket olarak işaretlendi.') }} className="lg:w-full">Yok say</Button>
        </div>
      </div>
    </article>
  )
}

function BulkModal({ txs, suggestions, onClose }: { txs: BankTransaction[]; suggestions: Map<string, MatchCandidate[]>; onClose: () => void }) {
  const customers = useCustomerMap()
  const total = txs.reduce((s, t) => s + t.amount, 0)
  const run = () => {
    const a = useStore.getState()
    const outcomes = txs.map((t) => a.matchBankTx(t.id, suggestions.get(t.id)![0].invoiceIds, { silent: true })).filter((o): o is MatchOutcome => !!o)
    const agent = describeOutcomes(outcomes)
    toast(`${txs.length} hareket eşleştirildi`, `${formatTL(total)} tahsilat faturalara işlendi.${agent ? ` Ajan: ${agent}` : ''}`)
    onClose()
  }
  return (
    <Modal open onClose={onClose} title="Yüksek güvenli eşleşmeleri onayla" description="Aşağıdaki eşleşmeler tutar ve unvan/fatura no birlikte tuttuğu için yüksek güvenli. Onayınızla toplu işlenir."
      footer={<><Button variant="ghost" onClick={onClose}>Vazgeç</Button><Button variant="success" icon={CheckCheck} onClick={run}>{txs.length} eşleşmeyi onayla</Button></>}>
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
        {txs.map((t) => {
          const s = suggestions.get(t.id)![0]
          return (
            <li key={t.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-800">{customers.get(s.customerId)?.shortName}</p>
                <p className="truncate text-xs text-slate-500">{t.senderName} · {plural(s.invoiceIds.length, 'fatura')} · güven %{Math.round(s.confidence * 100)}</p>
              </div>
              <span className="shrink-0 font-semibold tabular text-slate-900">{formatTL(t.amount)}</span>
            </li>
          )
        })}
      </ul>
      <p className="mt-3 text-right text-sm text-slate-600">Toplam <b className="tabular text-slate-900">{formatTL(total)}</b></p>
    </Modal>
  )
}

function ManualMatchModal({ tx, suggestion, onClose }: { tx: BankTransaction; suggestion?: MatchCandidate; onClose: () => void }) {
  const invoices = useInvoiceMap()
  const [customerId, setCustomerId] = useState(suggestion?.customerId ?? '')
  const [selected, setSelected] = useState<string[]>(suggestion?.invoiceIds ?? [])
  const total = round2(selected.reduce((s, id) => s + openAmount(invoices.get(id)!), 0))
  const diff = round2(tx.amount - total)
  const save = () => {
    useStore.getState().matchBankTx(tx.id, selected)
    onClose()
  }
  return (
    <Modal open size="lg" onClose={onClose} title="Elle eşleştir" description="Müşteriyi ve tahsilatın kapattığı faturaları seçin. Tutar en eski vadeli faturadan başlayarak dağıtılır."
      footer={<><Button variant="ghost" onClick={onClose}>Vazgeç</Button><Button variant="success" icon={Link2} onClick={save} disabled={!selected.length}>Eşleştir</Button></>}>
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3 rounded-xl bg-slate-50 p-3">
          <TxHeader tx={tx} />
          <p className="shrink-0 text-lg font-bold tabular text-emerald-700">+{formatTL(tx.amount)}</p>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <div className="[&_select]:pl-9"><CustomerSelect value={customerId} onChange={(id) => { setCustomerId(id); setSelected([]) }} /></div>
        </div>
        <InvoicePicker customerId={customerId} selected={selected} onChange={setSelected} />
        {selected.length > 0 && (
          <div className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm ${Math.abs(diff) < 0.01 ? 'bg-emerald-50 text-emerald-800' : diff < 0 ? 'bg-amber-50 text-amber-800' : 'bg-rose-50 text-rose-700'}`}>
            <span>Seçilen açık bakiye <b className="tabular">{formatTL(total)}</b></span>
            <span className="text-right">
              {Math.abs(diff) < 0.01 ? 'Tutar birebir tutuyor' : diff < 0 ? `Kısmi ödeme · ${formatTL(-diff)} açık kalır` : `${formatTL(diff)} fazla · avans/iade olarak ayrıca incelenmeli`}
            </span>
          </div>
        )}
      </div>
    </Modal>
  )
}

function HistoryTable({ txs }: { txs: BankTransaction[] }) {
  const invoices = useInvoiceMap()
  const customers = useCustomerMap()
  if (!txs.length) return <Card><EmptyState icon={ArrowRightLeft} title="Kayıt yok" description="Bu sekmede gösterilecek hareket bulunmuyor." /></Card>
  return (
    <Card flush>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-slate-50/70">
            <tr>
              <th className={thCls}>Tarih</th>
              <th className={thCls}>Gönderen</th>
              <th className={thCls}>Açıklama</th>
              <th className={thCls}>Eşleşen faturalar</th>
              <th className={`${thCls} text-right`}>Tutar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {txs.map((t) => {
              const invs = t.matchedInvoiceIds.map((id) => invoices.get(id)).filter(Boolean)
              const cust = invs[0] ? customers.get(invs[0]!.customerId) : undefined
              return (
                <tr key={t.id} className="hover:bg-slate-50/60">
                  <td className={`${tdCls} whitespace-nowrap text-slate-600`}>{formatDate(t.date)}</td>
                  <td className={tdCls}><p className="font-medium text-slate-800">{t.senderName}</p>{cust && <p className="text-[11px] text-slate-400">{cust.shortName}</p>}</td>
                  <td className={`${tdCls} max-w-[260px] truncate font-mono text-xs text-slate-500`} title={t.description}>{t.description}</td>
                  <td className={`${tdCls} text-xs text-slate-600`}>{invs.length ? invs.map((i) => i!.no).join(', ') : '—'}</td>
                  <td className={`${tdCls} text-right font-semibold tabular text-slate-900`}>{formatTL(t.amount)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {txs.length >= 60 && <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-400">Son 60 hareket gösteriliyor.</p>}
    </Card>
  )
}
