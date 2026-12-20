import {
  ArrowLeft,
  Ban,
  Bot,
  CalendarClock,
  Check,
  CircleCheck,
  ClipboardCheck,
  Eye,
  OctagonAlert,
  PencilLine,
  RefreshCw,
  Sparkles,
  ShieldCheck,
  TriangleAlert,
  Undo2,
  Info,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CHANNEL_META, ChannelBadge, ScoreRing, SegmentBadge } from '../components/domain/indicators'
import { MessagePreview } from '../components/domain/MessagePreview'
import { Avatar } from '../components/ui/Avatar'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Modal } from '../components/ui/Modal'
import { PageHeader } from '../components/ui/PageHeader'
import { Segmented } from '../components/ui/Segmented'
import { blockedUntil, checkCompliance, hasBlocking, hasHardBlock, nextSendSlot, type ComplianceIssue } from '../engine/compliance'
import { daysOverdue, openAmount } from '../engine/invoices'
import { TONE_LABEL } from '../engine/templates'
import { rewriteDraftWithAi, useAiReady } from '../lib/aiActions'
import { formatDate, formatDateTime, formatRelative, formatTL, scrollContentTop } from '../lib/format'
import { todayISO, useCustomerMap, useInsights, useInvoiceMap, useMemberName } from '../store/selectors'
import { toast } from '../store/toast'
import { useStore } from '../store/useStore'
import type { Channel, Draft, Tone } from '../types'
import { demoNow } from '../lib/demoClock'

type View = 'bekleyen' | 'islenen'

const REJECT_REASONS = [
  'Müşteriyle telefonda görüşüldü',
  'Ödeme yapıldı, kayıtlara henüz yansımadı',
  'Ton uygun değil',
  'Açık itiraz var',
  'Yanlış fatura / tutar',
]

const ISSUE_STYLE: Record<ComplianceIssue['level'], { icon: typeof Info; cls: string; label: string }> = {
  engel: { icon: OctagonAlert, cls: 'border-rose-200 bg-rose-50 text-rose-800', label: 'Engel' },
  uyari: { icon: TriangleAlert, cls: 'border-amber-200 bg-amber-50 text-amber-900', label: 'Uyarı' },
  bilgi: { icon: Info, cls: 'border-sky-200 bg-sky-50 text-sky-800', label: 'Bilgi' },
}

export default function ApprovalQueuePage() {
  const drafts = useStore((s) => s.drafts)
  const settings = useStore((s) => s.settings)
  const messages = useStore((s) => s.messages)
  const disputes = useStore((s) => s.disputes)
  const promises = useStore((s) => s.promises)
  const customers = useCustomerMap()
  const [params] = useSearchParams()
  const linked = params.get('taslak') ?? undefined
  const [view, setView] = useState<View>('bekleyen')
  const [selectedId, setSelectedId] = useState<string | undefined>()
  const [mobileDetail, setMobileDetail] = useState(false)

  // ?taslak=<id> ile gelinirse o taslak açılır (işlenmişse "İşlenen" sekmesinde)
  useEffect(() => {
    if (!linked) return
    const d = useStore.getState().drafts.find((x) => x.id === linked)
    if (!d) return
    setView(d.status === 'bekliyor' ? 'bekleyen' : 'islenen')
    setSelectedId(linked)
    setMobileDetail(true)
  }, [linked])

  const pending = useMemo(() => drafts.filter((d) => d.status === 'bekliyor').sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1)), [drafts])
  const processed = useMemo(() => drafts.filter((d) => d.status !== 'bekliyor').sort((a, b) => ((a.decidedAt ?? '') < (b.decidedAt ?? '') ? 1 : -1)), [drafts])
  const list = view === 'bekleyen' ? pending : processed

  // Her taslak için uyum kontrolü (liste rozetleri için)
  const issuesById = useMemo(() => {
    const now = demoNow()
    return new Map(
      pending.map((d) => [d.id, checkCompliance({ body: d.body, channel: d.channel, customerId: d.customerId, invoiceIds: d.invoiceIds, now, settings, messages, disputes, promises })]),
    )
  }, [pending, settings, messages, disputes, promises])

  // Açılışta (ve seçili taslak işlenince) engeli ya da sıklık sınırı olmayan ilk taslak seçilir
  useEffect(() => {
    if (list.find((d) => d.id === selectedId)) return
    const ready = view === 'bekleyen' ? list.find((d) => !hasBlocking(issuesById.get(d.id) ?? [])) : undefined
    setSelectedId((ready ?? list[0])?.id)
  }, [list, selectedId, view, issuesById])

  const selected = drafts.find((d) => d.id === selectedId)
  const blockedCount = [...issuesById.values()].filter(hasHardBlock).length

  return (
    <>
      <PageHeader
        title="Onay kuyruğu"
        badge={pending.length > 0 && <Badge tone="brand">{pending.length} bekliyor</Badge>}
        description="Ajanın hazırladığı mesaj taslakları. Metni düzenleyebilir, tonu ya da kanalı değiştirebilirsiniz. Hiçbir mesaj onayınız olmadan gönderilmez."
        actions={
          <Segmented<View>
            value={view}
            onChange={(v) => { setView(v); setMobileDetail(false) }}
            options={[
              { value: 'bekleyen', label: 'Bekleyen', count: pending.length },
              { value: 'islenen', label: 'İşlenen', count: processed.length },
            ]}
            ariaLabel="Görünüm"
          />
        }
      />

      {view === 'bekleyen' && pending.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-slate-600 ring-1 ring-slate-200">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden /> Her taslak gönderimden önce uyum kontrolünden geçer
          </span>
          {blockedCount > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1.5 text-rose-800 ring-1 ring-rose-200">
              <OctagonAlert className="h-3.5 w-3.5" aria-hidden /> {blockedCount} taslakta düzeltilmesi gereken engel var
            </span>
          )}
          {nextSendSlot(demoNow(), settings) && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-amber-900 ring-1 ring-amber-200">
              <CalendarClock className="h-3.5 w-3.5" aria-hidden /> Gönderim saatleri dışındasınız; onaylananlar planlanır
            </span>
          )}
        </div>
      )}

      {list.length === 0 ? (
        <Card>
          <EmptyState
            icon={view === 'bekleyen' ? CircleCheck : ClipboardCheck}
            title={view === 'bekleyen' ? 'Kuyruk boş — harika iş!' : 'Henüz işlenen taslak yok'}
            description={view === 'bekleyen' ? 'Ajan yeni hatırlatma zamanı gelen faturalar için taslak hazırladığında burada göreceksiniz.' : 'Onayladığınız veya reddettiğiniz taslaklar burada listelenir.'}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)]">
          {/* Liste */}
          <ul data-tour="taslaklar" className={`stagger space-y-2 ${mobileDetail ? 'hidden lg:block' : ''}`} aria-label="Taslaklar">
            {list.map((d) => {
              const c = customers.get(d.customerId)!
              const issues = issuesById.get(d.id) ?? []
              const blocked = hasHardBlock(issues)
              const timed = !blocked && hasBlocking(issues)
              const warn = issues.filter((i) => i.level === 'uyari').length
              const active = d.id === selectedId
              return (
                <li key={d.id}>
                  <button
                    type="button"
                    onClick={() => { setSelectedId(d.id); setMobileDetail(true); scrollContentTop() }}
                    className={`w-full rounded-xl border bg-white p-3.5 text-left transition ${
                      active ? 'border-brand-300 shadow-md shadow-brand-900/5 ring-2 ring-brand-100' : 'border-slate-200 hover:border-slate-300 hover:shadow-sm'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <Avatar name={c.shortName} id={c.id} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-semibold text-slate-900">{c.shortName}</p>
                          <span className="shrink-0 text-[11px] text-slate-400">{formatRelative(d.decidedAt ?? d.createdAt)}</span>
                        </div>
                        <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{d.reason}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <ChannelBadge channel={d.channel} />
                          {d.aiGenerated && <Badge tone="info" icon={Sparkles} title="Yapay zekâ ile yazıldı">YZ</Badge>}
                          <Badge tone="neutral">{TONE_LABEL[d.tone]}</Badge>
                          {view === 'bekleyen' && blocked && <Badge tone="danger" icon={OctagonAlert}>Engel</Badge>}
                          {view === 'bekleyen' && timed && <Badge tone="warning" icon={CalendarClock}>Sıklık sınırı</Badge>}
                          {view === 'bekleyen' && !blocked && !timed && warn > 0 && <Badge tone="warning" icon={TriangleAlert}>{warn} uyarı</Badge>}
                          {d.edited && <Badge tone="violet" icon={PencilLine}>Düzenlendi</Badge>}
                          {d.scheduledFor && d.status === 'bekliyor' && <Badge tone="info" icon={CalendarClock}>{formatDate(d.scheduledFor)}</Badge>}
                          {view === 'islenen' && <StatusBadge draft={d} />}
                        </div>
                      </div>
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>

          {/* Detay */}
          <div className={`min-w-0 ${mobileDetail ? '' : 'hidden lg:block'}`}>
            {selected && (
              <DraftDetail
                key={selected.id}
                draft={selected}
                onBack={() => setMobileDetail(false)}
                onDone={() => {
                  const idx = pending.findIndex((d) => d.id === selected.id)
                  const next = pending[idx + 1] ?? pending[idx - 1]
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

const toLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:00`

function StatusBadge({ draft }: { draft: Draft }) {
  if (draft.status === 'onaylandi') return <Badge tone="success" icon={Check}>Gönderildi</Badge>
  if (draft.status === 'planlandi') return <Badge tone="info" icon={CalendarClock}>Planlandı</Badge>
  if (draft.status === 'reddedildi') return <Badge tone="danger" icon={Ban}>Reddedildi</Badge>
  if (draft.status === 'geri_cekildi') return <Badge tone="neutral" icon={Undo2}>Geri çekildi</Badge>
  return null
}

function DraftDetail({ draft, onBack, onDone }: { draft: Draft; onBack: () => void; onDone: () => void }) {
  const customers = useCustomerMap()
  const invoiceMap = useInvoiceMap()
  const insights = useInsights()
  const memberName = useMemberName()
  const settings = useStore((s) => s.settings)
  const messages = useStore((s) => s.messages)
  const disputes = useStore((s) => s.disputes)
  const promises = useStore((s) => s.promises)
  const { updateDraft, regenerateDraft, approveDraft, rejectDraft } = useStore.getState()

  const c = customers.get(draft.customerId)!
  const ins = insights.get(c.id)!
  const invoices = draft.invoiceIds.map((id) => invoiceMap.get(id)!).filter(Boolean)
  const editable = draft.status === 'bekliyor'
  const [body, setBody] = useState(draft.body)
  const [subject, setSubject] = useState(draft.subject ?? '')
  const [tab, setTab] = useState<'duzenle' | 'onizle'>(editable ? 'duzenle' : 'onizle')
  const [rejectOpen, setRejectOpen] = useState(false)
  const [rejectReason, setRejectReason] = useState(REJECT_REASONS[0])
  const dirty = body !== draft.body || subject !== (draft.subject ?? '')
  const aiReady = useAiReady()
  const [aiBusy, setAiBusy] = useState(false)
  const writeWithAi = async () => {
    setAiBusy(true)
    await rewriteDraftWithAi(draft.id, draft.tone, draft.channel)
    setAiBusy(false)
  }

  useEffect(() => {
    setBody(draft.body)
    setSubject(draft.subject ?? '')
  }, [draft.body, draft.subject])

  const issues = useMemo(
    () => checkCompliance({ body, channel: draft.channel, customerId: c.id, invoiceIds: draft.invoiceIds, now: demoNow(), settings, messages, disputes, promises }),
    [body, draft.channel, draft.invoiceIds, c.id, settings, messages, disputes, promises],
  )
  const blocked = hasHardBlock(issues)
  const warnings = issues.filter((i) => i.level === 'uyari')
  const until = blockedUntil(issues)
  const willSchedule = !!until || (draft.scheduledFor && new Date(draft.scheduledFor) > demoNow()) || !!nextSendSlot(demoNow(), settings)
  const lastOut = messages.filter((m) => m.customerId === c.id && m.direction === 'giden').sort((a, b) => (a.at < b.at ? 1 : -1))[0]

  const save = () => {
    updateDraft(draft.id, { body, subject: subject || undefined })
    toast('Değişiklik kaydedildi', 'Taslak düzenlenmiş olarak işaretlendi.', 'bilgi')
  }
  const regenerate = (tone: Tone, channel: Channel) => {
    regenerateDraft(draft.id, tone, channel)
    toast('Ajan metni yeniden yazdı', `${TONE_LABEL[tone]} ton · ${CHANNEL_META[channel].label}`, 'bilgi')
  }
  const approve = () => {
    if (dirty) updateDraft(draft.id, { body, subject: subject || undefined })
    approveDraft(draft.id, until)
    onDone()
  }

  return (
    <div className="space-y-4 animate-enter">
      <button type="button" onClick={onBack} className="flex items-center gap-1.5 text-sm font-medium text-brand-700 lg:hidden">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Taslaklara dön
      </button>

      {/* Müşteri başlığı */}
      <Card>
        <div className="flex flex-wrap items-start gap-4">
          <ScoreRing score={ins.score} segment={ins.segment} size={52} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Link to={`/musteriler/${c.id}`} className="text-base font-semibold text-slate-900 hover:text-brand-700 hover:underline">{c.name}</Link>
              <SegmentBadge segment={ins.segment} withLabel />
            </div>
            <p className="mt-0.5 text-sm text-slate-500">
              {c.contactName} · {c.contactTitle} · {draft.channel === 'email' ? c.email : c.phone}
            </p>
            <p className="mt-2 inline-flex items-start gap-1.5 rounded-lg bg-brand-50 px-2.5 py-1.5 text-xs text-brand-900 ring-1 ring-brand-100">
              <Bot className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
              <span><span className="font-semibold">Neden bu taslak?</span> {draft.reason}{lastOut && <> · son mesaj {formatRelative(lastOut.at)}</>}</span>
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-500">Taslaktaki açık tutar</p>
            <p className="text-xl font-semibold tabular text-slate-900">{formatTL(invoices.reduce((s, i) => s + openAmount(i), 0))}</p>
          </div>
        </div>
        <div className="mt-4 overflow-x-auto rounded-lg border border-slate-100">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Fatura no</th>
                <th className="px-3 py-2 text-left font-medium">Vade</th>
                <th className="px-3 py-2 text-left font-medium">Durum</th>
                <th className="px-3 py-2 text-right font-medium">Açık tutar</th>
              </tr>
            </thead>
            <tbody className="tabular">
              {invoices.map((i) => {
                const od = daysOverdue(i, todayISO())
                return (
                  <tr key={i.id} className="border-t border-slate-100">
                    <td className="px-3 py-2 font-medium text-slate-800">{i.no}</td>
                    <td className="px-3 py-2 text-slate-600">{formatDate(i.dueDate)}</td>
                    <td className="px-3 py-2">{od > 0 ? <Badge tone={od > 30 ? 'danger' : 'warning'}>{od} gün gecikme</Badge> : <Badge tone="info">Vadesi gelmedi</Badge>}</td>
                    <td className="px-3 py-2 text-right font-medium text-slate-900">{formatTL(openAmount(i))}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Mesaj */}
      <Card
        title="Mesaj"
        subtitle={editable ? 'Ton veya kanalı değiştirirseniz ajan metni yeniden yazar.' : `${memberName(draft.decidedBy ?? '')} · ${draft.decidedAt ? formatDateTime(draft.decidedAt) : ''}`}
        action={<Segmented size="sm" value={tab} onChange={setTab} options={[{ value: 'duzenle', label: 'Düzenle' }, { value: 'onizle', label: 'Önizleme' }]} ariaLabel="Mesaj görünümü" />}
      >
        {editable && (
          <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500">Kanal</span>
              <Segmented<Channel>
                size="sm" value={draft.channel} onChange={(ch) => regenerate(draft.tone, ch)} ariaLabel="Kanal"
                options={(['whatsapp', 'email', 'sms'] as Channel[]).map((ch) => ({ value: ch, label: CHANNEL_META[ch].label }))}
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500">Ton</span>
              <Segmented<Tone>
                size="sm" value={draft.tone} onChange={(t) => regenerate(t, draft.channel)} ariaLabel="Ton"
                options={(['nazik', 'net', 'resmi'] as Tone[]).map((t) => ({ value: t, label: TONE_LABEL[t] }))}
              />
            </div>
            <Button size="sm" variant="ghost" icon={RefreshCw} onClick={() => regenerate(draft.tone, draft.channel)} disabled={aiBusy}>Yeniden yaz</Button>
            {aiReady && (
              <Button size="sm" variant="secondary" icon={Sparkles} onClick={writeWithAi} disabled={aiBusy} className={aiBusy ? 'animate-pulse' : ''}>
                {aiBusy ? 'Yapay zekâ yazıyor…' : 'Yapay zekâ ile yaz'}
              </Button>
            )}
          </div>
        )}

        {draft.aiGenerated && (
          <div className={`mb-4 rounded-lg px-3 py-2.5 text-xs ring-1 ${draft.aiNotes?.length ? 'bg-amber-50 text-amber-900 ring-amber-200' : 'bg-accent-50 text-accent-700 ring-accent-100'}`}>
            <p className="flex items-center gap-1.5 font-semibold">
              <Sparkles className="h-3.5 w-3.5" aria-hidden />
              {draft.aiNotes?.length ? 'Yapay zekâ taslağı · kontrol uyarıları var' : 'Yapay zekâ taslağı · otomatik kontrolden geçti'}
            </p>
            {draft.aiNotes?.length ? (
              <ul className="mt-1 list-disc space-y-0.5 pl-5">{draft.aiNotes.map((n) => <li key={n}>{n}</li>)}</ul>
            ) : (
              <p className="mt-0.5">Fatura numaraları, toplam tutar ve imza kayıtlarla aynı. Göndermeden önce yine de okuyun.</p>
            )}
          </div>
        )}

        {tab === 'duzenle' && editable ? (
          <div className="space-y-3">
            {draft.channel === 'email' && (
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-500">Konu</span>
                <input value={subject} onChange={(e) => setSubject(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100" />
              </label>
            )}
            <label className="block">
              <span className="mb-1 flex justify-between text-xs font-medium text-slate-500">
                <span>Metin</span>
                <span className="tabular">{body.length} karakter</span>
              </span>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={draft.channel === 'email' ? 9 : 5}
                className="w-full resize-y rounded-lg border border-slate-200 px-3 py-2.5 text-sm leading-relaxed focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
              />
            </label>
          </div>
        ) : (
          <MessagePreview channel={draft.channel} subject={editable ? subject : draft.subject} body={editable ? body : draft.body} customer={c} sender={settings.senderSignature} />
        )}

        {editable && (
          <div className="mt-4 space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> Uyum kontrolü
            </p>
            {issues.length === 0 ? (
              <p className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                <CircleCheck className="h-4 w-4" aria-hidden /> Sorun bulunmadı: saat, sıklık ve ifade kontrolleri geçti.
              </p>
            ) : (
              <ul className="space-y-2">
                {issues.map((i) => {
                  const s = ISSUE_STYLE[i.level]
                  return (
                    <li key={i.code} className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${s.cls}`}>
                      <s.icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                      <span><span className="font-semibold">{s.label}:</span> {i.message}</span>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        )}

        {draft.status === 'reddedildi' && draft.rejectReason && (
          <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">Ret gerekçesi: {draft.rejectReason}</p>
        )}
        {draft.status === 'geri_cekildi' && (
          <p className="mt-4 rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">Ajan bu taslağı geri çekti{draft.withdrawnReason ? `: ${draft.withdrawnReason}` : ''}. Mesaj gönderilmedi.</p>
        )}
        {draft.status === 'planlandi' && draft.scheduledFor && (
          <p className="mt-4 rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-800">Gönderim planlandı: {formatDateTime(draft.scheduledFor)}</p>
        )}
        {editable && (
          <div className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">
              {blocked ? (
                <span className="font-medium text-rose-700">Engelleyici uyarıyı düzeltmeden onaylanamaz.</span>
              ) : until ? (
                <span className="font-medium text-amber-800">Sıklık sınırı nedeniyle {formatDateTime(toLocal(until))} için planlanır.</span>
              ) : warnings.length ? (
                <span className="font-medium text-amber-800">
                  {warnings.length > 1 ? `${warnings.length} uyarı var. ` : ''}{warnings[0].message} Okuyup yine de onaylayabilirsiniz{willSchedule ? '; uygun saate planlanır' : ''}.
                </span>
              ) : willSchedule ? (
                'Onaylanınca uygun gönderim saatine planlanır.'
              ) : (
                'Onaylanınca hemen gönderilir (simülasyon).'
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="danger" icon={Ban} onClick={() => setRejectOpen(true)}>Reddet</Button>
              {dirty && <Button icon={PencilLine} onClick={save}>Kaydet</Button>}
              <Button variant="success" icon={willSchedule ? CalendarClock : Check} disabled={blocked} onClick={approve}>
                {until ? `Sınır açılınca planla (${formatDate(toLocal(until))})` : willSchedule ? 'Onayla ve planla' : 'Onayla ve gönder'}
              </Button>
            </div>
          </div>
        )}
      </Card>

      {!editable && (
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Eye className="h-4 w-4" aria-hidden /> Bu taslak işlendi; yalnızca görüntüleniyor.
        </div>
      )}

      <Modal
        open={rejectOpen}
        onClose={() => setRejectOpen(false)}
        title="Taslağı reddet"
        description="Gerekçe denetim kaydına yazılır ve ajanın sonraki önerilerini iyileştirmek için kullanılır."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRejectOpen(false)}>Vazgeç</Button>
            <Button variant="primary" icon={Ban} onClick={() => { rejectDraft(draft.id, rejectReason); setRejectOpen(false); onDone() }}>Reddet</Button>
          </>
        }
      >
        <fieldset className="space-y-2">
          <legend className="sr-only">Gerekçe</legend>
          {REJECT_REASONS.map((r) => (
            <label key={r} className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm transition ${rejectReason === r ? 'border-brand-300 bg-brand-50' : 'border-slate-200 hover:bg-slate-50'}`}>
              <input type="radio" name="reason" checked={rejectReason === r} onChange={() => setRejectReason(r)} className="accent-brand-700" />
              {r}
            </label>
          ))}
        </fieldset>
      </Modal>
    </div>
  )
}
