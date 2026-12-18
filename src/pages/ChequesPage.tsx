import { AlertOctagon, CalendarRange, CircleAlert, Info, Landmark, Repeat2, ScrollText, Search, TriangleAlert, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, type BadgeTone } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Field, StatBox, inputCls, tdCls, textareaCls, thCls } from '../components/ui/form'
import { Modal } from '../components/ui/Modal'
import { PageHeader } from '../components/ui/PageHeader'
import { Segmented } from '../components/ui/Segmented'
import { CHEQUE_KIND_LABEL, CHEQUE_STATUS_LABEL, CHEQUE_TRANSITIONS, chequeFlags, chequeWeeks, isActiveCheque, isProblemCheque, type ChequeFlag } from '../engine/cheques'
import { parseDate } from '../engine/dates'
import { formatDate, formatDayDistance, formatTL, formatTLCompact, plural } from '../lib/format'
import { todayISO, useCustomerMap, useInsights } from '../store/selectors'
import { useStore } from '../store/useStore'
import type { Cheque, ChequeKind, ChequeStatus } from '../types'

type Group = 'aktif' | 'sorunlu' | 'kapanan' | 'tumu'
const STATUS_TONE: Record<ChequeStatus, BadgeTone> = { portfoyde: 'brand', tahsilde: 'info', tahsil_edildi: 'success', karsiliksiz: 'danger', ciro_edildi: 'violet', protestolu: 'danger' }
const ACTION_LABEL: Partial<Record<ChequeStatus, string>> = { tahsilde: 'Tahsile ver', ciro_edildi: 'Ciro et', tahsil_edildi: 'Tahsil edildi', karsiliksiz: 'Karşılıksız', protestolu: 'Protesto et' }
const FLAG_ICON = { kritik: AlertOctagon, uyari: TriangleAlert, bilgi: Info }
const FLAG_CLS = { kritik: 'text-rose-600 bg-rose-50', uyari: 'text-amber-600 bg-amber-50', bilgi: 'text-slate-500 bg-slate-100' }
const SHORT_MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']
const shortDate = (iso: string) => {
  const d = parseDate(iso)
  return `${d.getDate()} ${SHORT_MONTHS[d.getMonth()]}`
}

export default function ChequesPage() {
  const cheques = useStore((s) => s.cheques)
  const customers = useCustomerMap()
  const insights = useInsights()
  const today = todayISO()
  const [group, setGroup] = useState<Group>('aktif')
  const [kind, setKind] = useState<ChequeKind | 'hepsi'>('hepsi')
  const [week, setWeek] = useState<number | null>(null)
  const [q, setQ] = useState('')
  const [pending, setPending] = useState<{ cheque: Cheque; to: ChequeStatus } | null>(null)

  const bounced = useMemo(() => {
    const m = new Map<string, number>()
    for (const c of cheques) if (isProblemCheque(c)) m.set(c.customerId, (m.get(c.customerId) ?? 0) + 1)
    return m
  }, [cheques])
  const flagsOf = (c: Cheque) => chequeFlags(c, { today, customerName: customers.get(c.customerId)?.name ?? '', segment: insights.get(c.customerId)?.segment, bouncedCount: isProblemCheque(c) ? 0 : bounced.get(c.customerId) ?? 0 })

  const active = cheques.filter(isActiveCheque)
  const problem = cheques.filter(isProblemCheque)
  const thisMonth = active.filter((c) => c.dueDate.slice(0, 7) === today.slice(0, 7))
  const weeks = useMemo(() => chequeWeeks(cheques, today, 8), [cheques, today])
  const maxWeek = Math.max(1, ...weeks.map((w) => w.total))
  const attention = active.filter((c) => flagsOf(c).some((f) => f.level !== 'bilgi')).length

  const list = useMemo(() => {
    const needle = q.trim().toLocaleLowerCase('tr')
    const weekIds = week !== null ? new Set(weeks[week].ids) : null
    return cheques
      .filter((c) => (group === 'aktif' ? isActiveCheque(c) : group === 'sorunlu' ? isProblemCheque(c) : group === 'kapanan' ? c.status === 'tahsil_edildi' || c.status === 'ciro_edildi' : true))
      .filter((c) => kind === 'hepsi' || c.kind === kind)
      .filter((c) => !weekIds || weekIds.has(c.id))
      .filter((c) => !needle || `${customers.get(c.customerId)?.shortName} ${c.no} ${c.drawer}`.toLocaleLowerCase('tr').includes(needle))
      .sort((a, b) => (group === 'kapanan' || group === 'tumu' ? (a.dueDate < b.dueDate ? 1 : -1) : a.dueDate < b.dueDate ? -1 : 1))
  }, [cheques, group, kind, week, weeks, q, customers])

  const visible = list.slice(0, 80)

  return (
    <div className="space-y-5">
      <PageHeader
        title="Çek ve senet"
        description="Müşterilerden alınan çek ve senetlerin portföyü. Vadesi yaklaşanları bankaya tahsile verin; karşılıksız çıkan evrakta fatura yeniden açılır ve takip görevi oluşur."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 stagger">
        <StatBox icon={Wallet} tone="brand" label="Portföy + tahsilde" value={formatTLCompact(active.reduce((s, c) => s + c.amount, 0))} hint={plural(active.length, 'evrak')} />
        <StatBox icon={CalendarRange} tone="accent" label="Bu ay vadesi gelen" value={formatTLCompact(thisMonth.reduce((s, c) => s + c.amount, 0))} hint={plural(thisMonth.length, 'evrak')} />
        <StatBox icon={CircleAlert} tone="amber" label="Dikkat gereken" value={attention} hint="vade yakın, gecikmiş ya da riskli" />
        <StatBox icon={AlertOctagon} tone="rose" label="Karşılıksız / protestolu" value={formatTLCompact(problem.reduce((s, c) => s + c.amount, 0))} hint={plural(problem.length, 'evrak')} />
      </div>

      <Card title="Vade takvimi" subtitle="Aktif evrakların önümüzdeki 8 haftaya dağılımı · vadesi geçmişler ilk haftada · bir haftaya tıklayınca liste süzülür" icon={CalendarRange}
        action={week !== null && <Button size="sm" variant="ghost" onClick={() => setWeek(null)}>Hafta filtresini kaldır</Button>}>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 scrollbar-thin">
          {weeks.map((w, i) => {
            const selected = week === i
            return (
              <button key={w.start} type="button" onClick={() => { setWeek(selected ? null : i); setGroup('aktif') }} aria-pressed={selected}
                aria-label={`${formatDate(w.start)} haftası: ${w.count} evrak, ${formatTL(w.total)}`}
                className={`flex min-w-[84px] flex-1 flex-col rounded-xl border p-2 text-left transition ${selected ? 'border-brand-400 bg-brand-50 ring-2 ring-brand-100' : i === 0 ? 'border-accent-300 bg-accent-50/50' : 'border-slate-200 hover:bg-slate-50'}`}>
                <span className={`text-[10.5px] font-medium ${i === 0 ? 'text-accent-700' : 'text-slate-400'}`}>{i === 0 ? 'Bu hafta' : `${shortDate(w.start)}`}</span>
                <div className="mt-2 flex h-16 items-end">
                  <div className={`w-full rounded-md ${w.total ? 'bg-brand-500' : 'bg-slate-100'}`} style={{ height: w.total ? `${Math.max(10, (w.total / maxWeek) * 100)}%` : '3px' }} />
                </div>
                <span className="mt-1.5 text-xs font-semibold tabular text-slate-800">{w.total ? formatTLCompact(w.total) : '—'}</span>
                <span className="text-[10.5px] text-slate-400">{w.count ? plural(w.count, 'evrak') : 'evrak yok'}</span>
              </button>
            )
          })}
        </div>
      </Card>

      <Card flush>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            <Segmented value={group} onChange={(g) => { setGroup(g); setWeek(null) }} ariaLabel="Evrak durumu"
              options={[
                { value: 'aktif', label: 'Aktif', count: active.length },
                { value: 'sorunlu', label: 'Sorunlu', count: problem.length },
                { value: 'kapanan', label: 'Kapanan' },
                { value: 'tumu', label: 'Tümü' },
              ]} />
            <Segmented size="sm" value={kind} onChange={setKind} ariaLabel="Evrak türü" options={[{ value: 'hepsi', label: 'Çek + senet' }, { value: 'cek', label: 'Çek' }, { value: 'senet', label: 'Senet' }]} />
          </div>
          <div className="relative lg:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Müşteri, evrak no, keşideci" className={`${inputCls} pl-9`} aria-label="Evrak ara" />
          </div>
        </div>
        {visible.length === 0 ? (
          <EmptyState icon={ScrollText} title="Bu filtrede evrak yok" description="Filtreleri değiştirerek diğer evraklara bakabilirsiniz." />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead className="bg-slate-50/70">
                  <tr>
                    <th className={thCls}>Evrak</th>
                    <th className={thCls}>Müşteri / keşideci</th>
                    <th className={thCls}>Vade</th>
                    <th className={`${thCls} text-right`}>Tutar</th>
                    <th className={thCls}>Durum ve dikkat</th>
                    <th className={`${thCls} text-right`}>İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visible.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/60">
                      <td className={`${tdCls} whitespace-nowrap`}>
                        <p className="font-medium text-slate-800">{CHEQUE_KIND_LABEL[c.kind]} · {c.no}</p>
                        <p className="text-[11px] text-slate-400">{c.bank ?? 'Senet'}</p>
                      </td>
                      <td className={`${tdCls} max-w-[200px]`}>
                        <Link to={`/musteriler/${c.customerId}`} className="font-medium text-slate-900 hover:text-brand-700">{customers.get(c.customerId)?.shortName}</Link>
                        <p className="truncate text-[11px] text-slate-400" title={c.drawer}>{c.drawer}</p>
                      </td>
                      <td className={`${tdCls} whitespace-nowrap`}>
                        <p className="text-slate-800">{formatDate(c.dueDate)}</p>
                        <p className="text-[11px] text-slate-400">{formatDayDistance(c.dueDate, today)}</p>
                      </td>
                      <td className={`${tdCls} whitespace-nowrap text-right font-semibold tabular text-slate-900`}>{formatTL(c.amount)}</td>
                      <td className={`${tdCls} max-w-[260px]`}>
                        <Badge tone={STATUS_TONE[c.status]} dot>{CHEQUE_STATUS_LABEL[c.status]}</Badge>
                        {flagsOf(c).length > 0 && <div className="mt-1.5"><Flags flags={flagsOf(c)} /></div>}
                      </td>
                      <td className={`${tdCls} text-right`}><Actions c={c} onPick={(to) => setPending({ cheque: c, to })} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-slate-100 md:hidden">
              {visible.map((c) => (
                <li key={c.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900">{customers.get(c.customerId)?.shortName}</p>
                      <p className="text-xs text-slate-500">{CHEQUE_KIND_LABEL[c.kind]} {c.no} · {formatDate(c.dueDate)} ({formatDayDistance(c.dueDate, today)})</p>
                    </div>
                    <div className="text-right">
                      <p className="whitespace-nowrap font-semibold tabular text-slate-900">{formatTL(c.amount)}</p>
                      <Badge tone={STATUS_TONE[c.status]} dot>{CHEQUE_STATUS_LABEL[c.status]}</Badge>
                    </div>
                  </div>
                  <Flags flags={flagsOf(c)} expanded />
                  <Actions c={c} onPick={(to) => setPending({ cheque: c, to })} />
                </li>
              ))}
            </ul>
            {list.length > visible.length && <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-400">{list.length} evraktan ilk {visible.length} tanesi gösteriliyor; aramayı daraltın.</p>}
          </>
        )}
      </Card>

      {pending && <StatusModal cheque={pending.cheque} to={pending.to} onClose={() => setPending(null)} />}
    </div>
  )
}

function Flags({ flags, expanded }: { flags: ChequeFlag[]; expanded?: boolean }) {
  if (!flags.length) return null
  return (
    <ul className="flex flex-col items-start gap-1">
      {flags.map((f) => {
        const Icon = FLAG_ICON[f.level]
        return (
          <li key={f.code} title={f.text} className={`inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] ${FLAG_CLS[f.level]}`}>
            <Icon className="h-3 w-3 shrink-0" aria-hidden />
            <span className={expanded ? '' : 'max-w-[230px] truncate'}>{f.text}</span>
          </li>
        )
      })}
    </ul>
  )
}

function Actions({ c, onPick }: { c: Cheque; onPick: (to: ChequeStatus) => void }) {
  const next = CHEQUE_TRANSITIONS[c.status]
  if (!next.length) return <span className="text-xs text-slate-400">Kapandı</span>
  const [main, ...rest] = next
  const Icon = main === 'tahsilde' ? Landmark : main === 'ciro_edildi' ? Repeat2 : undefined
  const danger = main === 'karsiliksiz' || main === 'protestolu'
  return (
    <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
      <Button size="sm" variant={danger ? 'ghost' : 'secondary'} icon={Icon} onClick={() => onPick(main)} className={danger ? 'text-rose-600 hover:bg-rose-50' : ''}>
        {ACTION_LABEL[main]}
      </Button>
      {rest.length > 0 && (
        <select
          value=""
          onChange={(e) => e.target.value && onPick(e.target.value as ChequeStatus)}
          className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-600 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-brand-100"
          aria-label="Diğer işlemler"
        >
          <option value="">Diğer…</option>
          {rest.map((to) => <option key={to} value={to}>{ACTION_LABEL[to]}</option>)}
        </select>
      )}
    </div>
  )
}

const CONFIRM_TEXT: Partial<Record<ChequeStatus, string>> = {
  tahsilde: 'Evrak bankaya tahsile verilecek. Vade günü banka hesabına geçmesi beklenir.',
  ciro_edildi: 'Evrak bir tedarikçiye ciro edilecek ve portföyden çıkacak. Karşılıksız çıkarsa sorumluluk devam eder.',
  tahsil_edildi: 'Evrakın bedeli hesaba geçti olarak işaretlenecek.',
  karsiliksiz: 'Evrak karşılıksız/ödenmedi olarak işaretlenecek. İlgili faturadaki ödeme geri alınır, fatura yeniden açılır ve sorumluya takip görevi açılır.',
  protestolu: 'Evrak protesto edildi olarak işaretlenecek. Hukuki süreç için not ekleyin.',
}

function StatusModal({ cheque, to, onClose }: { cheque: Cheque; to: ChequeStatus; onClose: () => void }) {
  const customer = useCustomerMap().get(cheque.customerId)
  const [note, setNote] = useState('')
  const danger = to === 'karsiliksiz' || to === 'protestolu'
  return (
    <Modal open size="sm" onClose={onClose} title={`${ACTION_LABEL[to]}: ${CHEQUE_KIND_LABEL[cheque.kind]} ${cheque.no}`} description={`${customer?.shortName} · ${formatTL(cheque.amount)} · vade ${formatDate(cheque.dueDate)}`}
      footer={<><Button variant="ghost" onClick={onClose}>Vazgeç</Button><Button variant={danger ? 'danger' : 'primary'} onClick={() => { useStore.getState().updateChequeStatus(cheque.id, to, note.trim() || undefined); onClose() }}>Onayla</Button></>}>
      <p className={`rounded-xl p-3 text-sm ${danger ? 'bg-rose-50 text-rose-800' : 'bg-slate-50 text-slate-700'}`}>{CONFIRM_TEXT[to]}</p>
      <Field label="Not (isteğe bağlı)" className="mt-4">
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className={textareaCls} placeholder={danger ? 'Örn. banka kaşeli, ibraz tarihi 12.12' : ''} />
      </Field>
    </Modal>
  )
}
