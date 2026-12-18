import {
  ArrowLeft, BellRing, Building2, FileText, Handshake, Mail, MessageSquareWarning, NotebookPen, Phone, PhoneCall, ScrollText, ShieldCheck, UserRound,
} from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CHANNEL_META, ChannelBadge, ScoreRing, SegmentBadge } from '../components/domain/indicators'
import { Avatar } from '../components/ui/Avatar'
import { Badge, type BadgeTone } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { inputCls, tdCls, textareaCls, thCls } from '../components/ui/form'
import { Segmented } from '../components/ui/Segmented'
import { CHEQUE_KIND_LABEL, CHEQUE_STATUS_LABEL } from '../engine/cheques'
import { nextBusinessDay } from '../engine/dates'
import { daysOverdue, INVOICE_STATUS_LABEL, invoiceStatus, openAmount, paidOffDate } from '../engine/invoices'
import { PROMISE_STATUS_LABEL } from '../engine/promises'
import { DISPUTE_REASON_LABEL, REPLY_LABEL } from '../engine/replyParser'
import { SEGMENT_INFO } from '../engine/scoring'
import { generateMessage } from '../engine/templates'
import { formatDate, formatDateTime, formatDayDistance, formatPercent, formatTL, formatTLCompact, plural } from '../lib/format'
import { todayISO, useInsights, useMemberName } from '../store/selectors'
import { toast } from '../store/toast'
import { useStore } from '../store/useStore'
import type { Channel, InvoiceStatus, Tone } from '../types'
import { OUTCOME_LABEL } from './CallListPage'
import { NewDisputeModal } from './DisputesPage'
import { NewPromiseModal } from './PromisesPage'

type Tab = 'acik' | 'gecmis' | 'iletisim' | 'kayitlar'
const STATUS_TONE: Record<InvoiceStatus, BadgeTone> = { odendi: 'success', kismi: 'warning', acik: 'info', gecikmis: 'danger' }
const TONE_FOR_SEGMENT: Record<string, Tone> = { A: 'nazik', B: 'nazik', C: 'net', D: 'net' }

export default function CustomerDetailPage() {
  const { id = '' } = useParams()
  const customer = useStore((s) => s.customers.find((c) => c.id === id))
  const team = useStore((s) => s.team)
  const allInvoices = useStore((s) => s.invoices)
  const insight = useInsights().get(id)
  const today = todayISO()
  const [tab, setTab] = useState<Tab>('acik')
  const [modal, setModal] = useState<'soz' | 'itiraz' | null>(null)

  const invoices = useMemo(() => allInvoices.filter((i) => i.customerId === id).sort((a, b) => (a.dueDate < b.dueDate ? 1 : -1)), [allInvoices, id])
  const open = invoices.filter((i) => openAmount(i) > 0).sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1))

  if (!customer || !insight) {
    return <Card><EmptyState icon={Building2} title="Müşteri bulunamadı" description="Bağlantı eski olabilir ya da örnek veri sıfırlanmış olabilir." action={<Link to="/musteriler"><Button variant="secondary" icon={ArrowLeft}>Müşterilere dön</Button></Link>} /></Card>
  }
  const member = team.find((t) => t.id === customer.assignedTo)
  const util = customer.creditLimit ? insight.open / customer.creditLimit : 0
  const overdueInv = open.filter((i) => i.dueDate < today)

  const draftReminder = () => {
    const s = useStore.getState()
    const targets = overdueInv.length ? overdueInv : open.slice(0, 1)
    if (!targets.length) return toast('Açık fatura yok', 'Bu müşteri için hatırlatma gerekmiyor.', 'bilgi')
    const channel: Channel = customer.preferredChannel === 'phone' ? 'whatsapp' : customer.preferredChannel
    const tone = TONE_FOR_SEGMENT[insight.segment]
    const gen = generateMessage({ customer, invoices: targets, today, sender: s.settings.senderSignature }, tone, channel, s.templates)
    s.addDraft({ customerId: customer.id, invoiceIds: targets.map((i) => i.id), channel, tone, subject: gen.subject, body: gen.body, reason: 'Müşteri kartından elle istendi' })
    toast('Hatırlatma taslağı hazırlandı', 'Onay kuyruğunda; uyum kontrolleri orada gösterilir.')
  }
  const callTask = () => {
    useStore.getState().addTask({ type: 'arama', customerId: customer.id, title: `${customer.shortName}: ödeme durumu için ara`, dueDate: nextBusinessDay(today), assigneeId: customer.assignedTo, source: 'Müşteri kartı' })
    toast('Arama görevi eklendi', `${member?.name} için, ${formatDate(nextBusinessDay(today))}.`)
  }

  return (
    <div className="space-y-5">
      <Link to="/musteriler" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:underline"><ArrowLeft className="h-4 w-4" /> Müşteriler</Link>

      <section className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,42,74,0.04),0_4px_16px_-8px_rgba(15,42,74,0.08)]">
        <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-gradient-to-br from-accent-100 to-brand-100 opacity-60 blur-2xl" aria-hidden />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <ScoreRing score={insight.score} segment={insight.segment} size={64} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-slate-900">{customer.shortName}</h1>
                <SegmentBadge segment={insight.segment} withLabel />
              </div>
              <p className="mt-0.5 text-sm text-slate-500">{customer.name}</p>
              <p className="mt-0.5 text-xs text-slate-400">Cari {customer.code} · VKN {customer.taxNo} · {customer.sector} · {customer.city} · {customer.customerSince.slice(0, 4)}'den beri müşteri</p>
              <p className="mt-2 text-xs text-slate-600">{SEGMENT_INFO[insight.segment].description}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 lg:max-w-[360px] lg:justify-end">
            <Button variant="primary" icon={BellRing} onClick={draftReminder}>Hatırlatma taslağı</Button>
            <Button variant="secondary" icon={PhoneCall} onClick={callTask}>Arama görevi</Button>
            <Button variant="secondary" icon={Handshake} onClick={() => setModal('soz')}>Söz kaydet</Button>
            <Button variant="ghost" icon={MessageSquareWarning} onClick={() => setModal('itiraz')}>İtiraz aç</Button>
          </div>
        </div>

        <div className="relative mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3 lg:grid-cols-5">
          <Metric label="Açık bakiye" value={formatTL(insight.open)} sub={plural(insight.openCount, 'fatura')} />
          <Metric label="Vadesi geçen" value={insight.overdue ? formatTL(insight.overdue) : '—'} sub={insight.maxOverdueDays ? `en eski ${insight.maxOverdueDays} gün` : 'gecikme yok'} danger={insight.overdue > 0} />
          <Metric label="Ortalama gecikme" value={`${Math.round(insight.avgDelayDays)} gün`} sub="ödenen faturalarda" />
          <Metric label="Söz tutma oranı" value={insight.promiseKeepRate === undefined ? '—' : formatPercent(insight.promiseKeepRate * 100)} sub="tüm sözler" />
          <Metric label="Limit kullanımı" value={`%${Math.round(util * 100)}`} sub={`limit ${formatTLCompact(customer.creditLimit)} · ${customer.paymentTermDays} gün vade`} danger={util > 1} />
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <Segmented value={tab} onChange={setTab} ariaLabel="Müşteri sekmeleri" options={[
            { value: 'acik', label: 'Açık faturalar', count: open.length },
            { value: 'gecmis', label: 'Fatura geçmişi', count: invoices.length },
            { value: 'iletisim', label: 'İletişim' },
            { value: 'kayitlar', label: 'Söz · itiraz · evrak' },
          ]} />
          {tab === 'acik' && <InvoiceTable invoices={open} today={today} empty="Bu müşterinin açık faturası yok." />}
          {tab === 'gecmis' && <InvoiceTable invoices={invoices} today={today} showPaid empty="Fatura kaydı yok." />}
          {tab === 'iletisim' && <Timeline customerId={id} />}
          {tab === 'kayitlar' && <Records customerId={id} today={today} />}
        </div>

        <div className="space-y-4">
          <Card title="İletişim bilgileri" icon={UserRound}>
            <dl className="space-y-2.5 text-sm">
              <Row icon={UserRound} label="Yetkili">{customer.contactName} <span className="text-slate-400">· {customer.contactTitle}</span></Row>
              <Row icon={Phone} label="Telefon"><a href={`tel:${customer.phone.replace(/\s/g, '')}`} className="text-brand-700 hover:underline">{customer.phone}</a></Row>
              <Row icon={Mail} label="E-posta"><a href={`mailto:${customer.email}`} className="block truncate text-brand-700 hover:underline" title={customer.email}>{customer.email}</a></Row>
              <Row icon={CHANNEL_META[customer.preferredChannel].icon} label="Tercih">{CHANNEL_META[customer.preferredChannel].label}</Row>
            </dl>
            <div className="mt-4 border-t border-slate-100 pt-3">
              <p className="mb-1 text-xs font-medium text-slate-500">Sorumlu</p>
              <div className="flex items-center gap-2">
                {member && <Avatar name={member.name} id={member.id} size="sm" />}
                <select value={customer.assignedTo} onChange={(e) => { useStore.getState().reassignCustomer(customer.id, e.target.value); toast('Sorumlu değiştirildi') }} className={inputCls} aria-label="Sorumlu">
                  {team.map((t) => <option key={t.id} value={t.id}>{t.name} · {t.title}</option>)}
                </select>
              </div>
            </div>
          </Card>

          <Card title="Skor nasıl hesaplandı?" subtitle="100 puandan düşülen cezalar" icon={ShieldCheck}>
            <ul className="space-y-2.5">
              {insight.factors.length === 0 && <li className="text-sm text-slate-500">Ceza yok — örnek bir müşteri.</li>}
              {insight.factors.map((f) => (
                <li key={f.label}>
                  <div className="flex justify-between text-xs"><span className="text-slate-600">{f.label}</span><span className="font-semibold tabular text-rose-600">−{Math.round(f.penalty)}</span></div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-rose-400" style={{ width: `${Math.min(100, (f.penalty / 40) * 100)}%` }} /></div>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11px] leading-relaxed text-slate-400">Skor kural tabanlıdır ve açıklanabilir; segment hatırlatma akışını ve tonunu belirler.</p>
          </Card>

          <NotesCard customerId={customer.id} initial={customer.notes ?? ''} />
        </div>
      </div>

      {modal === 'soz' && <NewPromiseModal initialCustomerId={customer.id} onClose={() => setModal(null)} />}
      {modal === 'itiraz' && <NewDisputeModal initialCustomerId={customer.id} onClose={() => setModal(null)} />}
    </div>
  )
}

function Metric({ label, value, sub, danger }: { label: string; value: string; sub?: string; danger?: boolean }) {
  return (
    <div>
      <p className="text-[11px] font-medium text-slate-500">{label}</p>
      <p className={`text-base font-semibold tabular ${danger ? 'text-rose-600' : 'text-slate-900'}`}>{value}</p>
      {sub && <p className="text-[11px] text-slate-400">{sub}</p>}
    </div>
  )
}

function Row({ icon: Icon, label, children }: { icon: typeof Phone; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
      <dt className="sr-only">{label}</dt>
      <dd className="min-w-0 flex-1 text-slate-700">{children}</dd>
    </div>
  )
}

function NotesCard({ customerId, initial }: { customerId: string; initial: string }) {
  const [text, setText] = useState(initial)
  const dirty = text !== initial
  return (
    <Card title="Notlar" icon={NotebookPen}>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} className={textareaCls} placeholder="Ekip için not: ödeme alışkanlığı, özel anlaşma…" />
      {dirty && <div className="mt-2 flex justify-end"><Button size="sm" variant="primary" onClick={() => { useStore.getState().updateCustomerNotes(customerId, text.trim()); toast('Not kaydedildi') }}>Kaydet</Button></div>}
    </Card>
  )
}

function InvoiceTable({ invoices, today, showPaid, empty }: { invoices: ReturnType<typeof useStore.getState>['invoices']; today: string; showPaid?: boolean; empty: string }) {
  const disputes = useStore((s) => s.disputes)
  const promises = useStore((s) => s.promises)
  if (!invoices.length) return <Card><EmptyState icon={FileText} title={empty} /></Card>
  return (
    <Card flush>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[620px] text-sm">
          <thead className="bg-slate-50/70">
            <tr>
              <th className={thCls}>Fatura</th>
              <th className={thCls}>Vade</th>
              <th className={`${thCls} text-right`}>Tutar</th>
              <th className={`${thCls} text-right`}>{showPaid ? 'Ödeme' : 'Açık'}</th>
              <th className={thCls}>Durum</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {invoices.map((i) => {
              const st = invoiceStatus(i, today)
              const dispute = disputes.find((d) => d.invoiceId === i.id && d.status !== 'cozuldu')
              const promise = promises.find((p) => p.status === 'bekliyor' && p.invoiceIds.includes(i.id))
              const paidOn = paidOffDate(i)
              return (
                <tr key={i.id} className="hover:bg-slate-50/60">
                  <td className={tdCls}><p className="font-medium text-slate-800">{i.no}</p><p className="max-w-[240px] truncate text-[11px] text-slate-400">{formatDate(i.issueDate)} · {i.description}</p></td>
                  <td className={`${tdCls} whitespace-nowrap`}><p className="text-slate-700">{formatDate(i.dueDate)}</p>{st !== 'odendi' && <p className={`text-[11px] ${daysOverdue(i, today) > 0 ? 'text-rose-600' : 'text-slate-400'}`}>{formatDayDistance(i.dueDate, today)}</p>}</td>
                  <td className={`${tdCls} whitespace-nowrap text-right tabular text-slate-700`}>{formatTL(i.amount)}</td>
                  <td className={`${tdCls} whitespace-nowrap text-right tabular`}>
                    {showPaid && st === 'odendi' ? <span className="text-xs text-slate-500">{paidOn ? formatDate(paidOn) : '—'}</span> : <span className="font-semibold text-slate-900">{formatTL(openAmount(i))}</span>}
                  </td>
                  <td className={tdCls}>
                    <div className="flex flex-wrap gap-1">
                      <Badge tone={STATUS_TONE[st]} dot>{INVOICE_STATUS_LABEL[st]}</Badge>
                      {dispute && <Badge tone="violet">İtirazda</Badge>}
                      {promise && <Badge tone="brand">Söz {formatDate(promise.promisedDate)}</Badge>}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function Timeline({ customerId }: { customerId: string }) {
  const messages = useStore((s) => s.messages)
  const replies = useStore((s) => s.replies)
  const calls = useStore((s) => s.callLogs)
  const memberName = useMemberName()
  const items = useMemo(() => {
    type Item = { at: string; kind: 'giden' | 'gelen' | 'arama'; channel: keyof typeof CHANNEL_META; title: string; body: string; badge?: ReactNode }
    const list: Item[] = [
      ...messages.filter((m) => m.customerId === customerId && m.channel !== 'phone').map((m): Item => ({ at: m.at, kind: m.direction, channel: m.channel, title: m.direction === 'giden' ? `Gönderilen mesaj${m.authorId ? ' · ' + memberName(m.authorId) : ''}` : 'Gelen mesaj', body: m.body })),
      ...replies.filter((r) => r.customerId === customerId).map((r): Item => ({ at: r.receivedAt, kind: 'gelen', channel: r.channel, title: 'Müşteri cevabı', body: r.body, badge: <Badge tone="info">{REPLY_LABEL[r.userLabel ?? r.agent.label]}</Badge> })),
      ...calls.filter((c) => c.customerId === customerId).map((c): Item => ({ at: c.at, kind: 'arama', channel: 'phone', title: `Telefon görüşmesi · ${memberName(c.byId)}`, body: c.note || '—', badge: <Badge tone="neutral">{OUTCOME_LABEL[c.outcome]}</Badge> })),
    ]
    const seen = new Set<string>()
    return list.filter((x) => { const k = x.at + x.body.slice(0, 30); if (seen.has(k)) return false; seen.add(k); return true }).sort((a, b) => (a.at < b.at ? 1 : -1))
  }, [messages, replies, calls, customerId, memberName])
  if (!items.length) return <Card><EmptyState icon={Mail} title="Henüz iletişim kaydı yok" /></Card>
  return (
    <Card>
      <ol className="relative space-y-4 border-l border-slate-200 pl-5">
        {items.map((x, idx) => (
          <li key={idx} className="relative">
            <span className={`absolute -left-[27px] top-1 flex h-3 w-3 rounded-full ring-4 ring-white ${x.kind === 'gelen' ? 'bg-accent-500' : x.kind === 'arama' ? 'bg-amber-500' : 'bg-brand-500'}`} aria-hidden />
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-medium text-slate-700">{x.title}</span>
              <ChannelBadge channel={x.channel} compact />
              {x.badge}
              <span className="ml-auto tabular">{formatDateTime(x.at)}</span>
            </div>
            <p className={`mt-1.5 whitespace-pre-line rounded-xl px-3 py-2 text-sm ${x.kind === 'gelen' ? 'bg-accent-50/70 text-slate-800' : 'bg-slate-50 text-slate-700'}`}>{x.body}</p>
          </li>
        ))}
      </ol>
    </Card>
  )
}

function Records({ customerId, today }: { customerId: string; today: string }) {
  const promises = useStore((s) => s.promises).filter((p) => p.customerId === customerId)
  const disputes = useStore((s) => s.disputes).filter((d) => d.customerId === customerId)
  const cheques = useStore((s) => s.cheques).filter((c) => c.customerId === customerId).sort((a, b) => (a.dueDate < b.dueDate ? 1 : -1))
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Ödeme sözleri" icon={Handshake}>
        {promises.length === 0 ? <p className="text-sm text-slate-400">Kayıt yok.</p> : (
          <ul className="divide-y divide-slate-100">
            {promises.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <span><span className="text-slate-800">{formatDate(p.promisedDate)}</span> <span className="text-xs text-slate-400">· {formatDayDistance(p.promisedDate, today)}</span></span>
                <span className="flex items-center gap-2"><span className="tabular text-slate-700">{formatTL(p.amount)}</span><Badge tone={p.status === 'tutuldu' ? 'success' : p.status === 'bozuldu' ? 'danger' : 'info'}>{PROMISE_STATUS_LABEL[p.status]}</Badge></span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="İtirazlar" icon={MessageSquareWarning}>
        {disputes.length === 0 ? <p className="text-sm text-slate-400">Kayıt yok.</p> : (
          <ul className="divide-y divide-slate-100">
            {disputes.map((d) => (
              <li key={d.id} className="py-2 text-sm">
                <div className="flex items-center justify-between gap-2"><span className="text-slate-800">{DISPUTE_REASON_LABEL[d.reason]}</span><Badge tone={d.status === 'cozuldu' ? 'success' : 'warning'}>{d.status === 'cozuldu' ? 'Çözüldü' : d.status === 'inceleniyor' ? 'İnceleniyor' : 'Açık'}</Badge></div>
                <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{d.resolution ?? d.description}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Çek ve senetler" icon={ScrollText} className="lg:col-span-2">
        {cheques.length === 0 ? <p className="text-sm text-slate-400">Bu müşteri havale ile ödüyor.</p> : (
          <ul className="divide-y divide-slate-100">
            {cheques.slice(0, 12).map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className="text-slate-800">{CHEQUE_KIND_LABEL[c.kind]} {c.no} <span className="text-xs text-slate-400">· vade {formatDate(c.dueDate)}</span></span>
                <span className="flex items-center gap-2"><span className="tabular text-slate-700">{formatTL(c.amount)}</span><Badge tone={c.status === 'karsiliksiz' || c.status === 'protestolu' ? 'danger' : c.status === 'tahsil_edildi' ? 'success' : 'brand'}>{CHEQUE_STATUS_LABEL[c.status]}</Badge></span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

