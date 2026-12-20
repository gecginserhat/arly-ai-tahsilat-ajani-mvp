import {
  ArrowLeft,
  Bot,
  CalendarDays,
  CircleCheck,
  FilePlus2,
  Handshake,
  Inbox,
  Percent,
  PhoneCall,
  Sparkles,
  Tag,
  TriangleAlert,
  Wallet,
} from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ChannelBadge, ConfidenceMeter, SegmentBadge } from '../components/domain/indicators'
import { Avatar } from '../components/ui/Avatar'
import { Badge, type BadgeTone } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Modal } from '../components/ui/Modal'
import { PageHeader } from '../components/ui/PageHeader'
import { Segmented } from '../components/ui/Segmented'
import { addDays, nextBusinessDay } from '../engine/dates'
import { openAmount } from '../engine/invoices'
import { DISPUTE_REASON_LABEL, REPLY_LABEL, suggestAction } from '../engine/replyParser'
import { generateMessage } from '../engine/templates'
import { formatDate, formatRelative, formatTL, formatTime, scrollContentTop } from '../lib/format'
import { todayISO, useCustomerMap, useInsights } from '../store/selectors'
import { toast } from '../store/toast'
import { useStore } from '../store/useStore'
import { readReplyWithAi, useAiReady } from '../lib/aiActions'
import type { DisputeReason, InboundReply, ReplyLabel } from '../types'

type View = 'bekleyen' | 'islenen'

export const LABEL_TONE: Record<ReplyLabel, BadgeTone> = {
  odeme_sozu: 'success',
  kismi_odeme: 'info',
  itiraz: 'danger',
  bilgi_istegi: 'violet',
  belirsiz: 'neutral',
}
const LABELS = Object.keys(REPLY_LABEL) as ReplyLabel[]
const effectiveLabel = (r: InboundReply) => r.userLabel ?? r.agent.label

/** Ajanın yakaladığı ifadeleri metin içinde vurgular */
function highlight(text: string, keywords: string[]): ReactNode[] {
  const keys = [...new Set(keywords.filter((k) => k.trim().length > 1))].sort((a, b) => b.length - a.length)
  if (!keys.length) return [text]
  const re = new RegExp(`(${keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g')
  return text.split(re).map((part, i) => (keys.includes(part) ? <mark key={i} className="hl">{part}</mark> : part))
}

export default function RepliesPage() {
  const replies = useStore((s) => s.replies)
  const customers = useCustomerMap()
  const [view, setView] = useState<View>('bekleyen')
  const [labelFilter, setLabelFilter] = useState<ReplyLabel | 'hepsi'>('hepsi')
  const [params] = useSearchParams()
  const linked = params.get('cevap') ?? undefined
  const [selectedId, setSelectedId] = useState<string | undefined>(linked)
  const [mobileDetail, setMobileDetail] = useState(!!linked)

  const base = useMemo(() => replies.filter((r) => (view === 'bekleyen' ? !r.handled : r.handled)), [replies, view])
  const list = useMemo(() => base.filter((r) => labelFilter === 'hepsi' || effectiveLabel(r) === labelFilter), [base, labelFilter])
  const counts = useMemo(() => {
    const m = new Map<ReplyLabel, number>()
    for (const r of base) m.set(effectiveLabel(r), (m.get(effectiveLabel(r)) ?? 0) + 1)
    return m
  }, [base])

  useEffect(() => {
    if (!list.find((r) => r.id === selectedId)) setSelectedId(list[0]?.id)
  }, [list, selectedId])
  const selected = replies.find((r) => r.id === selectedId)

  return (
    <>
      <PageHeader
        title="Gelen cevaplar"
        badge={!!replies.filter((r) => !r.handled).length && <Badge tone="info">{replies.filter((r) => !r.handled).length} yeni</Badge>}
        description="Müşterilerden gelen WhatsApp, e-posta ve SMS cevapları. Ajan her mesajı sınıflandırır, tarih ve tutarı yakalar, bir sonraki adımı önerir; siz onaylar ya da düzeltirsiniz."
        actions={
          <Segmented<View>
            value={view}
            onChange={(v) => { setView(v); setLabelFilter('hepsi'); setMobileDetail(false) }}
            options={[
              { value: 'bekleyen', label: 'İşlenmemiş', count: replies.filter((r) => !r.handled).length },
              { value: 'islenen', label: 'İşlenen', count: replies.filter((r) => r.handled).length },
            ]}
          />
        }
      />

      <div className="mb-4 flex flex-wrap gap-1.5">
        <FilterChip active={labelFilter === 'hepsi'} onClick={() => setLabelFilter('hepsi')}>Tümü · {base.length}</FilterChip>
        {LABELS.filter((l) => counts.get(l)).map((l) => (
          <FilterChip key={l} active={labelFilter === l} onClick={() => setLabelFilter(l)}>
            {REPLY_LABEL[l]} · {counts.get(l)}
          </FilterChip>
        ))}
      </div>

      {list.length === 0 ? (
        <Card>
          <EmptyState icon={view === 'bekleyen' ? CircleCheck : Inbox} title={view === 'bekleyen' ? 'Tüm cevaplar işlendi' : 'İşlenmiş cevap yok'} description="Yeni müşteri mesajları geldiğinde ajan sınıflandırıp burada gösterir." />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)]">
          <ul data-tour="cevaplar" className={`stagger space-y-2 ${mobileDetail ? 'hidden lg:block' : ''}`}>
            {list.map((r) => {
              const c = customers.get(r.customerId)!
              const label = effectiveLabel(r)
              const active = r.id === selectedId
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => { setSelectedId(r.id); setMobileDetail(true); scrollContentTop() }}
                    className={`w-full rounded-xl border bg-white p-3.5 text-left transition ${active ? 'border-brand-300 shadow-md shadow-brand-900/5 ring-2 ring-brand-100' : 'border-slate-200 hover:border-slate-300 hover:shadow-sm'}`}
                  >
                    <div className="flex items-start gap-3">
                      <span className="relative">
                        <Avatar name={c.shortName} id={c.id} size="sm" />
                        {!r.handled && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-sky-500 ring-2 ring-white" aria-label="yeni" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-semibold text-slate-900">{c.shortName}</p>
                          <span className="shrink-0 text-[11px] text-slate-400">{formatRelative(r.receivedAt)}</span>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-slate-600">{r.body}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <Badge tone={LABEL_TONE[label]} dot>{REPLY_LABEL[label]}</Badge>
                          <ChannelBadge channel={r.channel} compact />
                          {r.userLabel && <Badge tone="violet">Düzeltildi</Badge>}
                          {r.handled && r.handledAction && <Badge tone="success" icon={CircleCheck}>{r.handledAction}</Badge>}
                        </div>
                      </div>
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
          <div className={`min-w-0 ${mobileDetail ? '' : 'hidden lg:block'}`}>
            {selected && (
              <ReplyDetail
                key={selected.id}
                reply={selected}
                onBack={() => setMobileDetail(false)}
                onDone={() => {
                  const idx = list.findIndex((r) => r.id === selected.id)
                  const next = list[idx + 1] ?? list[idx - 1]
                  setSelectedId(next?.id)
                  if (!next) setMobileDetail(false)
                }}
              />
            )}
          </div>
        </div>
      )}
    </>
  )
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset transition ${active ? 'bg-brand-800 text-white ring-brand-800' : 'bg-white text-slate-600 ring-slate-200 hover:ring-slate-300'}`}
    >
      {children}
    </button>
  )
}

function ReplyDetail({ reply, onBack, onDone }: { reply: InboundReply; onBack: () => void; onDone: () => void }) {
  const customers = useCustomerMap()
  const insights = useInsights()
  const invoices = useStore((s) => s.invoices)
  const messages = useStore((s) => s.messages)
  const team = useStore((s) => s.team)
  const settings = useStore((s) => s.settings)
  const templates = useStore((s) => s.templates)
  const actions = useStore.getState()
  const c = customers.get(reply.customerId)!
  const ins = insights.get(c.id)!
  const label = effectiveLabel(reply)
  const x = reply.agent.extracted
  const openInvoices = invoices.filter((i) => i.customerId === c.id && openAmount(i) > 0)
  const [modal, setModal] = useState<'soz' | 'itiraz' | null>(null)
  const aiReady = useAiReady()
  const [aiBusy, setAiBusy] = useState(false)
  const readWithAi = async () => {
    setAiBusy(true)
    await readReplyWithAi(reply.id)
    setAiBusy(false)
  }

  // Konuşma bağlamı: bu cevaptan önceki son iki mesaj
  const thread = messages
    .filter((m) => m.customerId === c.id && m.at <= reply.receivedAt && m.channel !== 'phone')
    .sort((a, b) => (a.at < b.at ? -1 : 1))
    .slice(-3)

  const suggestion = reply.userLabel ? suggestAction(label, x) : reply.agent.suggestedAction

  const primary = (() => {
    switch (label) {
      case 'odeme_sozu':
      case 'kismi_odeme':
        return { label: 'Ödeme sözü oluştur', icon: Handshake, run: () => setModal('soz') }
      case 'itiraz':
        return { label: 'İtiraz kaydı aç', icon: TriangleAlert, run: () => setModal('itiraz') }
      case 'bilgi_istegi':
        return {
          label: 'Belge gönderim taslağı hazırla', icon: FilePlus2,
          run: () => {
            const gen = generateMessage({ customer: c, invoices: openInvoices.filter((i) => reply.invoiceIds.includes(i.id)).concat(openInvoices).slice(0, 1), today: todayISO(), sender: settings.senderSignature }, 'nazik', reply.channel, templates, 'tpl-belge')
            actions.addDraft({ customerId: c.id, invoiceIds: reply.invoiceIds, channel: reply.channel, tone: 'nazik', subject: gen.subject, body: gen.body, reason: 'Müşterinin bilgi isteğine cevap (fatura kopyası / ekstre)' })
            actions.resolveReply(reply.id, 'Belge taslağı hazırlandı')
            toast('Taslak onay kuyruğuna eklendi', 'Fatura kopyası ve ekstre içeren cevap hazır.')
            onDone()
          },
        }
      default:
        return {
          label: 'Arama listesine görev ekle', icon: PhoneCall,
          run: () => {
            actions.addTask({ type: 'arama', customerId: c.id, title: `${c.shortName}: net ödeme tarihi almak için ara`, dueDate: nextBusinessDay(todayISO()), assigneeId: c.assignedTo, source: 'Belirsiz cevap' })
            actions.resolveReply(reply.id, 'Arama görevi açıldı')
            toast('Arama görevi oluşturuldu', `${team.find((t) => t.id === c.assignedTo)?.name} için.`)
            onDone()
          },
        }
    }
  })()

  return (
    <div className="space-y-4 animate-enter">
      <button type="button" onClick={onBack} className="flex items-center gap-1.5 text-sm font-medium text-brand-700 lg:hidden">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Cevaplara dön
      </button>

      <Card>
        <div className="flex flex-wrap items-center gap-3">
          <Avatar name={c.shortName} id={c.id} size="lg" />
          <div className="min-w-0 flex-1 basis-48">
            <div className="flex flex-wrap items-center gap-2">
              <Link to={`/musteriler/${c.id}`} className="text-base font-semibold text-slate-900 hover:text-brand-700 hover:underline">{c.name}</Link>
              <SegmentBadge segment={ins.segment} withLabel />
            </div>
            <p className="text-sm text-slate-500">{c.contactName} · {c.contactTitle}</p>
          </div>
          <div className="ml-auto text-right">
            <p className="text-xs text-slate-500">Açık bakiye</p>
            <p className="text-lg font-semibold tabular text-slate-900">{formatTL(ins.open)}</p>
            {ins.overdue > 0 && <p className="text-xs tabular text-rose-700">{formatTL(ins.overdue)} vadesi geçmiş</p>}
          </div>
        </div>

        {/* Konuşma */}
        <div className="mt-4 space-y-3 rounded-xl bg-slate-50 p-4">
          {thread.map((m) => {
            const isThis = m.direction === 'gelen' && m.at === reply.receivedAt
            return (
              <div key={m.id} className={`flex ${m.direction === 'giden' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${m.direction === 'giden' ? 'rounded-tr-sm bg-brand-800 text-white/95' : `rounded-tl-sm bg-white text-slate-800 shadow-sm ring-1 ${isThis ? 'ring-2 ring-sky-300' : 'ring-slate-200'}`}`}>
                  {m.direction === 'giden' && <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-brand-200">Biz · {formatDate(m.at)} {formatTime(m.at)}</p>}
                  {m.direction === 'gelen' && <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-slate-400">{c.contactName} · {formatDate(m.at)} {formatTime(m.at)}</p>}
                  <p className="whitespace-pre-wrap">{isThis ? highlight(m.body, reply.agent.keywords) : m.body.length > 220 ? m.body.slice(0, 220) + '…' : m.body}</p>
                </div>
              </div>
            )
          })}
        </div>
      </Card>

      {/* Ajan analizi */}
      <Card
        icon={Bot}
        title="Ajanın okuması"
        subtitle={reply.agent.engine === 'kural' ? 'Kural tabanlı okuma · Türkçe anahtar kelime, tarih ve tutar yakalama' : 'Yapay zekâ ile okundu · sonuç yine sizin onayınızla uygulanır'}
        action={<ConfidenceMeter value={reply.agent.confidence} />}
      >
        {aiReady && !reply.handled && (
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" icon={Sparkles} onClick={readWithAi} disabled={aiBusy} className={aiBusy ? 'animate-pulse' : ''}>
              {aiBusy ? 'Yapay zekâ okuyor…' : reply.agent.engine === 'yapay_zeka' ? 'Yapay zekâ ile yeniden oku' : 'Yapay zekâ ile oku'}
            </Button>
            <span className="text-xs text-slate-500">Kural tabanlı okumayı Claude ile karşılaştırın.</span>
          </div>
        )}
        {reply.agent.engine === 'yapay_zeka' && reply.agent.rationale && (
          <p className="mb-4 flex items-start gap-1.5 rounded-lg bg-accent-50 px-3 py-2 text-xs text-accent-700 ring-1 ring-accent-100">
            <Sparkles className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
            <span><span className="font-semibold">Gerekçe:</span> {reply.agent.rationale}</span>
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-slate-500">Sınıflandırma:</span>
          <Badge tone={LABEL_TONE[label]} dot className="!text-sm">{REPLY_LABEL[label]}</Badge>
          {reply.userLabel && <span className="text-xs text-slate-400">(ajan: {REPLY_LABEL[reply.agent.label]})</span>}
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Field icon={CalendarDays} label="Tarih" value={x.date ? formatDate(x.date) : undefined} hint={x.dateText} />
          <Field icon={Wallet} label="Tutar" value={x.amount ? formatTL(x.amount) : undefined} hint={x.amountText ?? (x.fraction ? 'orandan hesaplandı' : undefined)} />
          <Field icon={Percent} label="Oran" value={x.fraction ? `%${Math.round(x.fraction * 100)}` : undefined} hint={x.fractionText} />
          <Field icon={Tag} label="İtiraz nedeni" value={x.disputeReason ? DISPUTE_REASON_LABEL[x.disputeReason] : undefined} />
        </dl>

        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Önerilen sonraki adım</p>
          <p className="mt-1 text-sm text-slate-800">{suggestion}</p>
          {!reply.handled && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="success" icon={primary.icon} onClick={primary.run}>{primary.label}</Button>
              <Button variant="ghost" icon={CircleCheck} onClick={() => { actions.resolveReply(reply.id, 'İşlendi olarak işaretlendi'); toast('Cevap işlendi', undefined, 'bilgi'); onDone() }}>
                İşlendi olarak işaretle
              </Button>
            </div>
          )}
        </div>

        {!reply.handled && (
          <div className="mt-4">
            <p className="mb-2 text-xs font-medium text-slate-500">Sınıflandırma yanlışsa düzeltin:</p>
            <div className="flex flex-wrap gap-1.5">
              {LABELS.map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => l !== label && actions.reclassifyReply(reply.id, l)}
                  className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset transition ${l === label ? 'bg-brand-800 text-white ring-brand-800' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'}`}
                >
                  {REPLY_LABEL[l]}
                </button>
              ))}
            </div>
          </div>
        )}
      </Card>

      {modal === 'soz' && (
        <PromiseModal
          reply={reply}
          defaultAmount={x.amount ?? openInvoices.filter((i) => reply.invoiceIds.includes(i.id)).reduce((s, i) => s + openAmount(i), 0) ?? 0}
          onClose={() => setModal(null)}
          onSaved={onDone}
        />
      )}
      {modal === 'itiraz' && <DisputeModal reply={reply} onClose={() => setModal(null)} onSaved={onDone} />}
    </div>
  )
}

function Field({ icon: Icon, label, value, hint }: { icon: typeof Tag; label: string; value?: string; hint?: string }) {
  return (
    <div className={`rounded-lg border px-3 py-2 ${value ? 'border-slate-200 bg-white' : 'border-dashed border-slate-200 bg-slate-50/50'}`}>
      <dt className="flex items-center gap-1 text-[11px] font-medium text-slate-500"><Icon className="h-3 w-3" aria-hidden /> {label}</dt>
      <dd className={`mt-0.5 text-sm font-semibold tabular ${value ? 'text-slate-900' : 'text-slate-300'}`}>{value ?? '—'}</dd>
      {hint && value && <dd className="truncate text-[11px] text-slate-400">“{hint}”</dd>}
    </div>
  )
}

const inputCls = 'h-9 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100'

function PromiseModal({ reply, defaultAmount, onClose, onSaved }: { reply: InboundReply; defaultAmount: number; onClose: () => void; onSaved: () => void }) {
  const invoices = useStore((s) => s.invoices).filter((i) => i.customerId === reply.customerId && openAmount(i) > 0)
  const actions = useStore.getState()
  const [date, setDate] = useState(reply.agent.extracted.date ?? addDays(todayISO(), 3))
  const [amount, setAmount] = useState(String(Math.round(defaultAmount || invoices.reduce((s, i) => s + openAmount(i), 0))))
  const [selected, setSelected] = useState<string[]>(reply.invoiceIds.length ? reply.invoiceIds : invoices.slice(0, 1).map((i) => i.id))
  const save = () => {
    actions.createPromise({ customerId: reply.customerId, invoiceIds: selected, promisedDate: date, amount: Number(amount) || 0, source: reply.channel, note: reply.body.slice(0, 120) })
    actions.resolveReply(reply.id, 'Ödeme sözü kaydedildi')
    toast('Ödeme sözü kaydedildi', `${formatDate(date)} · ${formatTL(Number(amount) || 0)}. O güne kadar hatırlatma gönderilmeyecek.`)
    onClose()
    onSaved()
  }
  return (
    <Modal
      open onClose={onClose} title="Ödeme sözü oluştur" description="Ajanın yakaladığı bilgiler dolduruldu; kontrol edip kaydedin."
      footer={<><Button variant="ghost" onClick={onClose}>Vazgeç</Button><Button variant="success" icon={Handshake} onClick={save} disabled={!selected.length || !date}>Kaydet</Button></>}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-slate-500">Söz tarihi</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-slate-500">Tutar (₺)</span>
          <input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputCls} tabular`} />
        </label>
      </div>
      <fieldset className="mt-4">
        <legend className="mb-1 text-xs font-medium text-slate-500">İlgili faturalar</legend>
        <div className="max-h-48 space-y-1.5 overflow-y-auto">
          {invoices.map((i) => (
            <label key={i.id} className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50">
              <input type="checkbox" className="accent-brand-700" checked={selected.includes(i.id)} onChange={(e) => setSelected((s) => (e.target.checked ? [...s, i.id] : s.filter((x) => x !== i.id)))} />
              <span className="flex-1 font-medium text-slate-800">{i.no}</span>
              <span className="text-xs text-slate-500">vade {formatDate(i.dueDate)}</span>
              <span className="tabular text-slate-900">{formatTL(openAmount(i))}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </Modal>
  )
}

function DisputeModal({ reply, onClose, onSaved }: { reply: InboundReply; onClose: () => void; onSaved: () => void }) {
  const invoices = useStore((s) => s.invoices).filter((i) => i.customerId === reply.customerId)
  const team = useStore((s) => s.team)
  const actions = useStore.getState()
  const [reason, setReason] = useState<DisputeReason>(reply.agent.extracted.disputeReason ?? 'fiyat')
  const [invoiceId, setInvoiceId] = useState(reply.invoiceIds[0] ?? invoices[0]?.id)
  const inv = invoices.find((i) => i.id === invoiceId)
  const [amount, setAmount] = useState(String(Math.round(inv ? openAmount(inv) || inv.amount : 0)))
  const [ownerId, setOwnerId] = useState(reason === 'fatura_hatasi' || reason === 'fiyat' ? 'u4' : 'u2')
  const [description, setDescription] = useState(reply.body)
  const save = () => {
    actions.createDispute({ customerId: reply.customerId, invoiceId, reason, amount: Number(amount) || 0, description, ownerId })
    actions.resolveReply(reply.id, 'İtiraz kaydı açıldı')
    toast('İtiraz kaydı açıldı', `${team.find((t) => t.id === ownerId)?.name} sorumlu olarak atandı; bu fatura için hatırlatmalar duraklatıldı.`)
    onClose()
    onSaved()
  }
  return (
    <Modal
      open onClose={onClose} title="İtiraz kaydı aç" description="İtiraz çözülene kadar ilgili fatura için hatırlatma gönderilmez."
      footer={<><Button variant="ghost" onClick={onClose}>Vazgeç</Button><Button variant="primary" icon={TriangleAlert} onClick={save} disabled={!invoiceId}>İtirazı kaydet</Button></>}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">Neden</span>
          <select value={reason} onChange={(e) => setReason(e.target.value as DisputeReason)} className={inputCls}>
            {(Object.keys(DISPUTE_REASON_LABEL) as DisputeReason[]).map((r) => <option key={r} value={r}>{DISPUTE_REASON_LABEL[r]}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">Fatura</span>
          <select value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)} className={inputCls}>
            {invoices.map((i) => <option key={i.id} value={i.id}>{i.no} · {formatTL(i.amount)}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">İtiraz edilen tutar (₺)</span>
          <input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputCls} tabular`} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">Sorumlu</span>
          <select value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className={inputCls}>
            {team.map((t) => <option key={t.id} value={t.id}>{t.name} · {t.title}</option>)}
          </select>
        </label>
      </div>
      <label className="mt-4 block">
        <span className="mb-1 block text-xs font-medium text-slate-500">Açıklama</span>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100" />
      </label>
    </Modal>
  )
}
