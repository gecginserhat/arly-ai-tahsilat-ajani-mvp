import { BellRing, CalendarClock, CircleCheck, CircleX, Handshake, Plus, Search, TrendingUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChannelBadge } from '../components/domain/indicators'
import { CustomerSelect, InvoicePicker } from '../components/domain/pickers'
import { Badge, type BadgeTone } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Field, StatBox, inputCls, tdCls, textareaCls, thCls } from '../components/ui/form'
import { Modal } from '../components/ui/Modal'
import { PageHeader } from '../components/ui/PageHeader'
import { Segmented } from '../components/ui/Segmented'
import { CHANNEL_META } from '../components/domain/indicators'
import { addDays, diffDays, parseDate } from '../engine/dates'
import { openAmount } from '../engine/invoices'
import { paidSincePromise, PROMISE_STATUS_LABEL } from '../engine/promises'
import { generateMessage } from '../engine/templates'
import { formatDate, formatDayDistance, formatTL, formatTLCompact, formatPercent, plural } from '../lib/format'
import { todayISO, useCustomerMap, useMemberName } from '../store/selectors'
import { toast } from '../store/toast'
import { useStore } from '../store/useStore'
import type { Channel, ContactChannel, PaymentPromise, PromiseStatus } from '../types'

const STATUS_TONE: Record<PromiseStatus, BadgeTone> = { bekliyor: 'info', tutuldu: 'success', bozuldu: 'danger' }
type Filter = PromiseStatus | 'tumu'
const SHORT_WD = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt']

export default function PromisesPage() {
  const promises = useStore((s) => s.promises)
  const invoices = useStore((s) => s.invoices)
  const customers = useCustomerMap()
  const memberName = useMemberName()
  const today = todayISO()
  const [filter, setFilter] = useState<Filter>('bekliyor')
  const [day, setDay] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [creating, setCreating] = useState(false)

  const pending = promises.filter((p) => p.status === 'bekliyor')
  const decided90 = promises.filter((p) => p.status !== 'bekliyor' && p.promisedDate >= addDays(today, -90))
  const keepRate = decided90.length ? decided90.filter((p) => p.status === 'tutuldu').length / decided90.length : 0
  const thisWeek = pending.filter((p) => p.promisedDate <= addDays(today, 7))
  const brokenOpen = promises.filter((p) => p.status === 'bozuldu' && p.promisedDate >= addDays(today, -30))

  // 14 günlük şerit: 3 gün geri, 10 gün ileri
  const strip = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const date = addDays(today, i - 3)
        const items = promises.filter((p) => p.promisedDate === date && (p.status === 'bekliyor' || date <= today))
        return { date, items, total: items.reduce((s, p) => s + p.amount, 0) }
      }),
    [promises, today],
  )
  const maxDay = Math.max(1, ...strip.map((d) => d.total))

  const list = useMemo(() => {
    const needle = q.trim().toLocaleLowerCase('tr')
    return promises
      .filter((p) => filter === 'tumu' || p.status === filter)
      .filter((p) => !day || p.promisedDate === day)
      .filter((p) => !needle || customers.get(p.customerId)?.shortName.toLocaleLowerCase('tr').includes(needle))
      .sort((a, b) => (filter === 'bekliyor' ? (a.promisedDate < b.promisedDate ? -1 : 1) : a.promisedDate < b.promisedDate ? 1 : -1))
  }, [promises, filter, day, q, customers])

  const counts = { bekliyor: pending.length, tutuldu: promises.filter((p) => p.status === 'tutuldu').length, bozuldu: promises.filter((p) => p.status === 'bozuldu').length }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Ödeme sözleri"
        description="Müşterinin verdiği tarih ve tutar sözleri. Söz tarihine kadar o müşteriye hatırlatma gönderilmez; tarih geçip ödeme gelmezse ajan sözü bozuldu sayar ve takip görevi açar."
        actions={<Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>Yeni söz</Button>}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 stagger">
        <StatBox icon={Handshake} tone="brand" label="Bekleyen söz" value={formatTLCompact(pending.reduce((s, p) => s + p.amount, 0))} hint={plural(pending.length, 'söz')} />
        <StatBox icon={CalendarClock} tone="accent" label="7 gün içinde" value={formatTLCompact(thisWeek.reduce((s, p) => s + p.amount, 0))} hint={plural(thisWeek.length, 'söz')} />
        <StatBox icon={TrendingUp} tone="emerald" label="Tutulma oranı · 90 gün" value={formatPercent(keepRate * 100)} hint={`${decided90.length} sonuçlanan sözden`} />
        <StatBox icon={CircleX} tone="rose" label="Bozulan · son 30 gün" value={brokenOpen.length} hint={brokenOpen.length === 0 ? "takip gerektiren söz yok" : brokenOpen.length === 1 ? "bunun için takip görevi açıldı" : "her biri için takip görevi açıldı"} />
      </div>

      <Card title="Söz takvimi" subtitle="Bugünden 3 gün öncesi ve 10 gün sonrası · bir güne tıklayınca liste o güne süzülür" icon={CalendarClock}
        action={day && <Button size="sm" variant="ghost" onClick={() => setDay(null)}>Gün filtresini kaldır</Button>}>
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 scrollbar-thin">
          {strip.map((d) => {
            const isToday = d.date === today
            const past = d.date < today
            const broken = d.items.some((p) => p.status === 'bozuldu')
            const selected = day === d.date
            const wd = parseDate(d.date).getDay()
            return (
              <button
                key={d.date}
                type="button"
                onClick={() => setDay(selected ? null : d.date)}
                className={`flex min-w-[60px] flex-1 flex-col items-center rounded-xl border px-1.5 pb-2 pt-1.5 text-center transition ${
                  selected ? 'border-brand-400 bg-brand-50 ring-2 ring-brand-100' : isToday ? 'border-accent-300 bg-accent-50/60' : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                } ${wd === 0 || wd === 6 ? 'opacity-70' : ''}`}
                aria-pressed={selected}
                aria-label={`${formatDate(d.date)}: ${d.items.length} söz, ${formatTL(d.total)}`}
              >
                <span className={`text-[10px] font-medium uppercase ${isToday ? 'text-accent-700' : 'text-slate-400'}`}>{isToday ? 'Bugün' : SHORT_WD[wd]}</span>
                <span className="text-sm font-semibold tabular text-slate-800">{parseDate(d.date).getDate()}</span>
                <div className="mt-1.5 flex h-12 w-full items-end justify-center">
                  {d.total > 0 ? (
                    <div className={`w-5 rounded-t-md ${broken ? 'bg-rose-400' : past ? 'bg-emerald-400' : 'bg-brand-500'}`} style={{ height: `${Math.max(12, (d.total / maxDay) * 100)}%` }} />
                  ) : (
                    <div className="h-0.5 w-5 rounded bg-slate-200" />
                  )}
                </div>
                <span className="mt-1 h-4 text-[10.5px] tabular text-slate-500">{d.total > 0 ? formatTLCompact(d.total).replace(' ₺', '') : ''}</span>
              </button>
            )
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-4 text-[11px] text-slate-500">
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-brand-500" /> Bekleyen</span>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-emerald-400" /> Tutuldu</span>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-rose-400" /> Bozuldu</span>
        </div>
      </Card>

      <Card flush>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <Segmented
            value={filter}
            onChange={setFilter}
            ariaLabel="Söz durumu"
            options={[
              { value: 'bekliyor', label: 'Bekleyen', count: counts.bekliyor },
              { value: 'tutuldu', label: 'Tutuldu', count: counts.tutuldu },
              { value: 'bozuldu', label: 'Bozuldu', count: counts.bozuldu },
              { value: 'tumu', label: 'Tümü' },
            ]}
          />
          <div className="relative sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Müşteri ara" className={`${inputCls} pl-9`} aria-label="Müşteri ara" />
          </div>
        </div>
        {list.length === 0 ? (
          <EmptyState icon={Handshake} title="Bu filtrede söz yok" description={day ? `${formatDate(day)} için kayıt bulunamadı.` : 'Gelen cevaplardan ya da aramalardan söz kaydedildiğinde burada görünür.'} />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead className="bg-slate-50/70">
                  <tr>
                    <th className={thCls}>Müşteri</th>
                    <th className={thCls}>Söz tarihi</th>
                    <th className={`${thCls} text-right`}>Tutar</th>
                    <th className={thCls}>Gerçekleşen</th>
                    <th className={thCls}>Kaynak</th>
                    <th className={thCls}>Durum</th>
                    <th className={`${thCls} text-right`}>İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {list.map((p) => (
                    <PromiseRow key={p.id} p={p} paid={paidSincePromise(p, invoices, today)} today={today} customerName={customers.get(p.customerId)?.shortName ?? ''} by={memberName(p.createdBy)} />
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-slate-100 md:hidden">
              {list.map((p) => (
                <PromiseCard key={p.id} p={p} paid={paidSincePromise(p, invoices, today)} today={today} customerName={customers.get(p.customerId)?.shortName ?? ''} />
              ))}
            </ul>
          </>
        )}
      </Card>

      {creating && <NewPromiseModal onClose={() => setCreating(false)} />}
    </div>
  )
}

function Progress({ paid, amount }: { paid: number; amount: number }) {
  const pct = Math.min(100, amount ? (paid / amount) * 100 : 0)
  return (
    <div className="min-w-[120px]">
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
        <div className={`h-full rounded-full ${pct >= 95 ? 'bg-emerald-500' : 'bg-brand-500'}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1 text-[11px] tabular text-slate-500">{formatTL(paid)} · %{Math.round(pct)}</p>
    </div>
  )
}

function DueLabel({ p, today }: { p: PaymentPromise; today: string }) {
  const d = diffDays(today, p.promisedDate)
  const cls = p.status !== 'bekliyor' ? 'text-slate-500' : d < 0 ? 'text-rose-600' : d <= 1 ? 'text-amber-600' : 'text-slate-500'
  return (
    <div>
      <p className="font-medium text-slate-800">{formatDate(p.promisedDate)}</p>
      <p className={`text-[11px] ${cls}`}>{formatDayDistance(p.promisedDate, today)}</p>
    </div>
  )
}

function usePromiseActions(p: PaymentPromise) {
  const actions = useStore.getState()
  const remind = () => {
    const s = useStore.getState()
    const c = s.customers.find((x) => x.id === p.customerId)!
    const invs = s.invoices.filter((i) => p.invoiceIds.includes(i.id))
    const channel: Channel = c.preferredChannel === 'phone' ? 'whatsapp' : c.preferredChannel
    const gen = generateMessage({ customer: c, invoices: invs.length ? invs : s.invoices.filter((i) => i.customerId === c.id && openAmount(i) > 0).slice(0, 1), today: todayISO(), sender: s.settings.senderSignature, promiseDate: p.promisedDate, promiseAmount: p.amount }, 'nazik', channel, s.templates, 'tpl-soz-hatirlatma')
    actions.addDraft({ customerId: c.id, invoiceIds: p.invoiceIds, channel, tone: 'nazik', subject: gen.subject, body: gen.body, reason: `Ödeme sözü hatırlatması (söz tarihi ${formatDate(p.promisedDate)})` })
    toast('Hatırlatma taslağı hazırlandı', 'Onay kuyruğunda sizi bekliyor; onaylamadan gönderilmez.')
  }
  return {
    remind,
    keep: () => {
      actions.setPromiseStatus(p.id, 'tutuldu')
      toast('Söz tutuldu olarak işaretlendi')
    },
    breakIt: () => {
      actions.setPromiseStatus(p.id, 'bozuldu')
      toast('Söz bozuldu olarak işaretlendi', 'Sorumlu kişiye takip görevi açıldı.', 'uyari')
    },
  }
}

function PromiseActions({ p, today }: { p: PaymentPromise; today: string }) {
  const a = usePromiseActions(p)
  if (p.status !== 'bekliyor') return <span className="text-xs text-slate-400">{p.followUpTaskId ? 'Takip görevi açıldı' : '—'}</span>
  return (
    <div className="flex flex-wrap justify-end gap-1.5">
      {diffDays(today, p.promisedDate) <= 2 && <Button size="sm" variant="secondary" icon={BellRing} onClick={a.remind} title="Söz hatırlatması taslağı">Hatırlat</Button>}
      <Button size="sm" variant="ghost" icon={CircleCheck} onClick={a.keep} className="text-emerald-700 hover:bg-emerald-50">Tutuldu</Button>
      <Button size="sm" variant="ghost" icon={CircleX} onClick={a.breakIt} className="text-rose-600 hover:bg-rose-50">Bozuldu</Button>
    </div>
  )
}

function PromiseRow({ p, paid, today, customerName, by }: { p: PaymentPromise; paid: number; today: string; customerName: string; by: string }) {
  return (
    <tr className="hover:bg-slate-50/60">
      <td className={tdCls}>
        <Link to={`/musteriler/${p.customerId}`} className="font-medium text-slate-900 hover:text-brand-700">{customerName}</Link>
        <p className="text-[11px] text-slate-400">{plural(p.invoiceIds.length, 'fatura')} · {by}</p>
      </td>
      <td className={tdCls}><DueLabel p={p} today={today} /></td>
      <td className={`${tdCls} text-right font-semibold tabular text-slate-900`}>{formatTL(p.amount)}</td>
      <td className={tdCls}><Progress paid={paid} amount={p.amount} /></td>
      <td className={tdCls}><ChannelBadge channel={p.source} compact /></td>
      <td className={tdCls}><Badge tone={STATUS_TONE[p.status]} dot>{PROMISE_STATUS_LABEL[p.status]}</Badge></td>
      <td className={`${tdCls} text-right`}><PromiseActions p={p} today={today} /></td>
    </tr>
  )
}

function PromiseCard({ p, paid, today, customerName }: { p: PaymentPromise; paid: number; today: string; customerName: string }) {
  return (
    <li className="space-y-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link to={`/musteriler/${p.customerId}`} className="font-medium text-slate-900">{customerName}</Link>
          <p className="text-xs text-slate-500">{formatDate(p.promisedDate)} · {formatDayDistance(p.promisedDate, today)}</p>
        </div>
        <div className="text-right">
          <p className="whitespace-nowrap font-semibold tabular text-slate-900">{formatTL(p.amount)}</p>
          <Badge tone={STATUS_TONE[p.status]} dot>{PROMISE_STATUS_LABEL[p.status]}</Badge>
        </div>
      </div>
      <Progress paid={paid} amount={p.amount} />
      <PromiseActions p={p} today={today} />
    </li>
  )
}

export function NewPromiseModal({ onClose, initialCustomerId = '' }: { onClose: () => void; initialCustomerId?: string }) {
  const invoices = useStore((s) => s.invoices)
  const [customerId, setCustomerId] = useState(initialCustomerId)
  const [selected, setSelected] = useState<string[]>([])
  const [date, setDate] = useState(addDays(todayISO(), 5))
  const [amount, setAmount] = useState('')
  const [source, setSource] = useState<ContactChannel>('phone')
  const [note, setNote] = useState('')
  const selectedTotal = invoices.filter((i) => selected.includes(i.id)).reduce((s, i) => s + openAmount(i), 0)
  const valid = customerId && selected.length && date >= todayISO() && Number(amount || selectedTotal) > 0
  const save = () => {
    useStore.getState().createPromise({ customerId, invoiceIds: selected, promisedDate: date, amount: Number(amount) || selectedTotal, source, note: note || undefined })
    toast('Ödeme sözü kaydedildi', `${formatDate(date)} tarihine kadar bu faturalar için hatırlatma gönderilmeyecek.`)
    onClose()
  }
  return (
    <Modal
      open onClose={onClose} size="lg" title="Yeni ödeme sözü" description="Telefonda ya da yüz yüze alınan sözü kaydedin."
      footer={<><Button variant="ghost" onClick={onClose}>Vazgeç</Button><Button variant="primary" icon={Handshake} onClick={save} disabled={!valid}>Sözü kaydet</Button></>}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Müşteri" className="sm:col-span-2">
          <CustomerSelect value={customerId} onChange={(id) => { setCustomerId(id); setSelected([]) }} />
        </Field>
        <div className="sm:col-span-2">
          <p className="mb-1 text-xs font-medium text-slate-500">Söz kapsamındaki faturalar</p>
          <InvoicePicker customerId={customerId} selected={selected} onChange={setSelected} />
        </div>
        <Field label="Söz tarihi" hint={date < todayISO() ? 'Geçmiş tarih seçilemez.' : undefined}>
          <input type="date" value={date} min={todayISO()} onChange={(e) => setDate(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Tutar (₺)" hint={selected.length ? `Boş bırakılırsa seçili faturaların açık bakiyesi: ${formatTL(selectedTotal)}` : undefined}>
          <input type="number" min={0} value={amount} placeholder={selectedTotal ? String(Math.round(selectedTotal)) : ''} onChange={(e) => setAmount(e.target.value)} className={`${inputCls} tabular`} />
        </Field>
        <Field label="Sözün alındığı kanal">
          <select value={source} onChange={(e) => setSource(e.target.value as ContactChannel)} className={inputCls}>
            {(Object.keys(CHANNEL_META) as ContactChannel[]).map((c) => <option key={c} value={c}>{CHANNEL_META[c].label}</option>)}
          </select>
        </Field>
        <Field label="Not (isteğe bağlı)">
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={1} className={textareaCls} placeholder="Örn. muhasebe müdürüyle görüşüldü" />
        </Field>
      </div>
    </Modal>
  )
}

