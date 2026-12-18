import { ChevronLeft, ChevronRight, ChevronsUpDown, Download, FileText, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CustomerSelect } from '../components/domain/pickers'
import { Badge, type BadgeTone } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Modal } from '../components/ui/Modal'
import { inputCls, tdCls, thCls } from '../components/ui/form'
import { PageHeader } from '../components/ui/PageHeader'
import { Segmented } from '../components/ui/Segmented'
import { daysOverdue, INVOICE_STATUS_LABEL, invoiceStatus, openAmount, paidAmount } from '../engine/invoices'
import { AGING_LABELS, agingKey, type AgingKey } from '../engine/metrics'
import { downloadCSV } from '../lib/csv'
import { formatDate, formatDayDistance, formatTL, plural } from '../lib/format'
import { todayISO, useCustomerMap } from '../store/selectors'
import { useStore } from '../store/useStore'
import type { Invoice, InvoiceStatus } from '../types'

type StatusFilter = 'acik_hepsi' | InvoiceStatus | 'tumu'
type SortKey = 'vade' | 'tutar' | 'acik' | 'no'
const STATUS_TONE: Record<InvoiceStatus, BadgeTone> = { odendi: 'success', kismi: 'warning', acik: 'info', gecikmis: 'danger' }
const PAGE = 25
const METHOD_LABEL = { havale: 'Havale/EFT', cek: 'Çek', senet: 'Senet', kredi_karti: 'Kredi kartı', nakit: 'Nakit' }

export default function InvoicesPage() {
  const invoices = useStore((s) => s.invoices)
  const disputes = useStore((s) => s.disputes)
  const promises = useStore((s) => s.promises)
  const customers = useCustomerMap()
  const today = todayISO()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const yas = (params.get('yas') ?? '') as AgingKey | ''
  const musteri = params.get('musteri') ?? ''
  const durum = (params.get('durum') ?? 'acik_hepsi') as StatusFilter
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'vade', dir: 1 })
  const [page, setPage] = useState(0)
  const [detail, setDetail] = useState<Invoice | null>(null)

  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params)
    if (v) next.set(k, v)
    else next.delete(k)
    setParams(next, { replace: true })
    setPage(0)
  }

  const disputed = useMemo(() => new Set(disputes.filter((d) => d.status !== 'cozuldu').map((d) => d.invoiceId)), [disputes])
  const promised = useMemo(() => new Map(promises.filter((p) => p.status === 'bekliyor').flatMap((p) => p.invoiceIds.map((id) => [id, p.promisedDate] as const))), [promises])

  const filtered = useMemo(() => {
    const needle = q.trim().toLocaleLowerCase('tr')
    return invoices.filter((i) => {
      const st = invoiceStatus(i, today)
      if (durum === 'acik_hepsi' && st === 'odendi') return false
      if (durum !== 'acik_hepsi' && durum !== 'tumu' && st !== durum) return false
      if (yas && (openAmount(i) <= 0 || agingKey(daysOverdue(i, today)) !== yas || (yas === 'vadesi_gelmemis' && i.dueDate < today))) return false
      if (musteri && i.customerId !== musteri) return false
      if (needle && !`${i.no} ${customers.get(i.customerId)?.shortName} ${i.description}`.toLocaleLowerCase('tr').includes(needle)) return false
      return true
    })
  }, [invoices, q, yas, musteri, durum, today, customers])

  const sorted = useMemo(() => {
    const val = (i: Invoice) => (sort.key === 'vade' ? i.dueDate : sort.key === 'tutar' ? i.amount : sort.key === 'acik' ? openAmount(i) : i.no)
    return [...filtered].sort((a, b) => (val(a) < val(b) ? -sort.dir : val(a) > val(b) ? sort.dir : 0))
  }, [filtered, sort])

  const pages = Math.max(1, Math.ceil(sorted.length / PAGE))
  const visible = sorted.slice(page * PAGE, page * PAGE + PAGE)
  const totals = { amount: filtered.reduce((s, i) => s + i.amount, 0), open: filtered.reduce((s, i) => s + openAmount(i), 0) }
  const statusCount = (st: InvoiceStatus) => invoices.filter((i) => invoiceStatus(i, today) === st).length

  const toggleSort = (key: SortKey) => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : key === 'vade' || key === 'no' ? 1 : -1 }))
  const SortTh = ({ k, children, right }: { k: SortKey; children: string; right?: boolean }) => (
    <th className={`${thCls} ${right ? 'text-right' : ''}`} aria-sort={sort.key === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => toggleSort(k)} className={`inline-flex items-center gap-1 uppercase hover:text-slate-800 ${sort.key === k ? 'text-slate-800' : ''}`}>
        {children}<ChevronsUpDown className="h-3 w-3" aria-hidden />
      </button>
    </th>
  )

  const exportCsv = () =>
    downloadCSV(`arly-faturalar-${today}.csv`, [
      ['Fatura no', 'Cari kod', 'Müşteri', 'Fatura tarihi', 'Vade', 'Tutar', 'Ödenen', 'Açık', 'Durum'],
      ...sorted.map((i) => [i.no, customers.get(i.customerId)?.code ?? '', customers.get(i.customerId)?.name ?? '', formatDate(i.issueDate), formatDate(i.dueDate), i.amount, paidAmount(i), openAmount(i), INVOICE_STATUS_LABEL[invoiceStatus(i, today)]]),
    ])

  const activeFilters = [yas && { k: 'yas', label: `Yaş: ${AGING_LABELS[yas]}` }, musteri && { k: 'musteri', label: `Müşteri: ${customers.get(musteri)?.shortName}` }].filter(Boolean) as { k: string; label: string }[]

  return (
    <div className="space-y-5">
      <PageHeader title="Faturalar" description="ERP'den aktarılan satış faturaları ve tahsilat durumları. Ödemeler banka mutabakatı ve çek/senet işlemleriyle otomatik işlenir."
        actions={<Button variant="secondary" icon={Download} onClick={exportCsv} disabled={!sorted.length}>CSV indir</Button>} />

      <Card flush>
        <div className="space-y-3 border-b border-slate-100 p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <Segmented value={durum} onChange={(v) => set('durum', v === 'acik_hepsi' ? '' : v)} ariaLabel="Fatura durumu" options={[
              { value: 'acik_hepsi', label: 'Açık olanlar' },
              { value: 'gecikmis', label: 'Gecikmiş', count: statusCount('gecikmis') },
              { value: 'kismi', label: 'Kısmi', count: statusCount('kismi') },
              { value: 'acik', label: 'Vadesi gelmemiş', count: statusCount('acik') },
              { value: 'odendi', label: 'Ödendi', count: statusCount('odendi') },
              { value: 'tumu', label: 'Tümü' },
            ]} />
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={q} onChange={(e) => set('q', e.target.value)} placeholder="Fatura no, müşteri, açıklama" className={`${inputCls} pl-9`} aria-label="Fatura ara" />
            </div>
            <CustomerSelect value={musteri} onChange={(v) => set('musteri', v)} placeholder="Tüm müşteriler" />
            <select value={yas} onChange={(e) => set('yas', e.target.value)} className={inputCls} aria-label="Yaşlandırma">
              <option value="">Tüm yaşlar</option>
              {(Object.keys(AGING_LABELS) as AgingKey[]).map((k) => <option key={k} value={k}>{AGING_LABELS[k]}</option>)}
            </select>
          </div>
          {activeFilters.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {activeFilters.map((f) => (
                <button key={f.k} type="button" onClick={() => set(f.k, '')} className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700 hover:bg-brand-100">
                  {f.label}<X className="h-3 w-3" aria-label="Filtreyi kaldır" />
                </button>
              ))}
            </div>
          )}
        </div>

        {visible.length === 0 ? (
          <EmptyState icon={FileText} title="Eşleşen fatura yok" description="Filtreleri değiştirerek tekrar deneyin." />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead className="bg-slate-50/70">
                  <tr>
                    <SortTh k="no">Fatura</SortTh>
                    <th className={thCls}>Müşteri</th>
                    <SortTh k="vade">Vade</SortTh>
                    <SortTh k="tutar" right>Tutar</SortTh>
                    <SortTh k="acik" right>Açık</SortTh>
                    <th className={thCls}>Durum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visible.map((i) => {
                    const st = invoiceStatus(i, today)
                    return (
                      <tr key={i.id} onClick={() => setDetail(i)} className="cursor-pointer hover:bg-brand-50/40">
                        <td className={tdCls}><p className="font-medium text-slate-800">{i.no}</p><p className="text-[11px] text-slate-400">{formatDate(i.issueDate)}</p></td>
                        <td className={`${tdCls} max-w-[220px]`}><Link to={`/musteriler/${i.customerId}`} onClick={(e) => e.stopPropagation()} className="truncate text-slate-800 hover:text-brand-700">{customers.get(i.customerId)?.shortName}</Link><p className="truncate text-[11px] text-slate-400">{i.description}</p></td>
                        <td className={`${tdCls} whitespace-nowrap`}><p className="text-slate-700">{formatDate(i.dueDate)}</p>{st !== 'odendi' && <p className={`text-[11px] ${i.dueDate < today ? 'text-rose-600' : 'text-slate-400'}`}>{formatDayDistance(i.dueDate, today)}</p>}</td>
                        <td className={`${tdCls} whitespace-nowrap text-right tabular text-slate-600`}>{formatTL(i.amount)}</td>
                        <td className={`${tdCls} whitespace-nowrap text-right font-semibold tabular text-slate-900`}>{openAmount(i) > 0 ? formatTL(openAmount(i)) : '—'}</td>
                        <td className={tdCls}>
                          <div className="flex flex-wrap gap-1">
                            <Badge tone={STATUS_TONE[st]} dot>{INVOICE_STATUS_LABEL[st]}</Badge>
                            {disputed.has(i.id) && <Badge tone="violet">İtirazda</Badge>}
                            {promised.has(i.id) && <Badge tone="brand">Söz {formatDate(promised.get(i.id)!)}</Badge>}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-slate-100 md:hidden">
              {visible.map((i) => {
                const st = invoiceStatus(i, today)
                return (
                  <li key={i.id}>
                    <button type="button" onClick={() => setDetail(i)} className="flex w-full items-start justify-between gap-3 p-4 text-left">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900">{customers.get(i.customerId)?.shortName}</p>
                        <p className="text-xs text-slate-500">{i.no} · vade {formatDate(i.dueDate)}</p>
                        <div className="mt-1 flex flex-wrap gap-1"><Badge tone={STATUS_TONE[st]} dot>{INVOICE_STATUS_LABEL[st]}</Badge>{disputed.has(i.id) && <Badge tone="violet">İtirazda</Badge>}</div>
                      </div>
                      <p className="whitespace-nowrap font-semibold tabular text-slate-900">{formatTL(openAmount(i) || i.amount)}</p>
                    </button>
                  </li>
                )
              })}
            </ul>
            <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/60 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
              <p className="text-slate-600">{plural(filtered.length, 'fatura')} · tutar <b className="tabular text-slate-900">{formatTL(totals.amount)}</b> · açık <b className="tabular text-slate-900">{formatTL(totals.open)}</b></p>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="ghost" icon={ChevronLeft} onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0} aria-label="Önceki sayfa" />
                <span className="tabular text-xs text-slate-500">{page + 1} / {pages}</span>
                <Button size="sm" variant="ghost" icon={ChevronRight} onClick={() => setPage((p) => Math.min(pages - 1, p + 1))} disabled={page >= pages - 1} aria-label="Sonraki sayfa" />
              </div>
            </div>
          </>
        )}
      </Card>

      {detail && <InvoiceModal invoice={detail} onClose={() => setDetail(null)} />}
    </div>
  )
}

function InvoiceModal({ invoice, onClose }: { invoice: Invoice; onClose: () => void }) {
  const live = useStore((s) => s.invoices.find((i) => i.id === invoice.id)) ?? invoice
  const customer = useCustomerMap().get(live.customerId)
  const today = todayISO()
  const st = invoiceStatus(live, today)
  return (
    <Modal open onClose={onClose} title={`Fatura ${live.no}`} description={`${customer?.name} · ${live.description}`}
      footer={<><Link to={`/musteriler/${live.customerId}`}><Button variant="secondary">Müşteri kartı</Button></Link><Button variant="primary" onClick={onClose}>Kapat</Button></>}>
      <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div><p className="text-[11px] text-slate-400">Fatura tarihi</p><p className="text-slate-800">{formatDate(live.issueDate)}</p></div>
        <div><p className="text-[11px] text-slate-400">Vade</p><p className="text-slate-800">{formatDate(live.dueDate)}</p></div>
        <div><p className="text-[11px] text-slate-400">Tutar</p><p className="font-semibold tabular text-slate-900">{formatTL(live.amount)}</p></div>
        <div><p className="text-[11px] text-slate-400">Durum</p><Badge tone={STATUS_TONE[st]} dot>{INVOICE_STATUS_LABEL[st]}</Badge></div>
      </div>
      <h3 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wide text-slate-500">Tahsilatlar</h3>
      {live.payments.length === 0 ? <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500">Henüz tahsilat yok.</p> : (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {live.payments.map((p) => (
            <li key={p.id} className="flex items-center justify-between px-3 py-2 text-sm">
              <span className="text-slate-700">{formatDate(p.date)} <span className="text-xs text-slate-400">· {METHOD_LABEL[p.method]}{p.bankTxId ? ' · banka mutabakatı' : ''}</span></span>
              <span className="font-medium tabular text-emerald-700">+{formatTL(p.amount)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-right text-sm text-slate-600">Açık bakiye <b className="tabular text-slate-900">{formatTL(openAmount(live))}</b></p>
    </Modal>
  )
}
