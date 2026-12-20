import { ArrowRight, Building2, CircleCheck, Inbox, Clock, NotebookPen, Phone, PhoneCall, PhoneOff, Repeat, TriangleAlert, Handshake, Wallet } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { PriorityBar, ScoreRing, SegmentBadge } from '../components/domain/indicators'
import { Avatar } from '../components/ui/Avatar'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { Modal } from '../components/ui/Modal'
import { PageHeader } from '../components/ui/PageHeader'
import { Segmented } from '../components/ui/Segmented'
import type { CallCandidate } from '../engine/callList'
import { addDays, nextBusinessDay } from '../engine/dates'
import { formatDate, formatRelative, formatTL, formatTLCompact, formatTime } from '../lib/format'
import { todayISO, useCallList, useCustomerMap, useInsights, useMemberName } from '../store/selectors'
import { toast } from '../store/toast'
import { useStore } from '../store/useStore'
import type { CallOutcome } from '../types'

const OUTCOMES: { value: CallOutcome; label: string; icon: typeof Phone }[] = [
  { value: 'soz_verdi', label: 'Söz verdi', icon: Handshake },
  { value: 'odedi', label: 'Ödediğini söyledi', icon: Wallet },
  { value: 'tekrar_ara', label: 'Tekrar ara', icon: Repeat },
  { value: 'ulasilamadi', label: 'Ulaşılamadı', icon: PhoneOff },
  { value: 'itiraz', label: 'İtiraz etti', icon: TriangleAlert },
]
export const OUTCOME_LABEL = Object.fromEntries(OUTCOMES.map((o) => [o.value, o.label])) as Record<CallOutcome, string>

const REASON_TONE = { kritik: 'danger', uyari: 'warning', bilgi: 'neutral' } as const

export default function CallListPage() {
  const list = useCallList()
  const customers = useCustomerMap()
  const insights = useInsights()
  const me = useStore((s) => s.settings.currentUserId)
  const callLogs = useStore((s) => s.callLogs)
  const memberName = useMemberName()
  const [scope, setScope] = useState<'hepsi' | 'benim'>('hepsi')
  const [active, setActive] = useState<CallCandidate | null>(null)
  const today = todayISO()

  const shown = useMemo(() => list.filter((x) => scope === 'hepsi' || customers.get(x.customerId)?.assignedTo === me), [list, scope, customers, me])
  const doneToday = callLogs.filter((l) => l.at.slice(0, 10) === today)
  const total = shown.reduce((s, x) => s + x.overdueAmount, 0)

  return (
    <>
      <PageHeader
        title="Arama listesi"
        badge={<Badge tone="violet">{list.length} müşteri</Badge>}
        description="Bugün telefonla aranması gereken müşteriler. Sıralama gecikme tutarı ve süresi, bozulan sözler, cevapsız mesajlar ve risk segmentine göre yapılır; her satırda gerekçe yazar."
        actions={
          <Segmented
            value={scope}
            onChange={setScope}
            options={[
              { value: 'hepsi', label: 'Tüm ekip', count: list.length },
              { value: 'benim', label: 'Bana atananlar', count: list.filter((x) => customers.get(x.customerId)?.assignedTo === me).length },
            ]}
          />
        }
      />

      <div className="stagger mb-5 grid gap-3 sm:grid-cols-3">
        <Stat icon={PhoneCall} label="Aranacak müşteri" value={String(shown.length)} tone="bg-violet-50 text-violet-700" />
        <Stat icon={Wallet} label="Listedeki vadesi geçen tutar" value={formatTLCompact(total)} tone="bg-rose-50 text-rose-700" />
        <Stat icon={CircleCheck} label="Bugün tamamlanan arama" value={String(doneToday.length)} tone="bg-emerald-50 text-emerald-700" />
      </div>

      {shown.length === 0 ? (
        <Card>
          <EmptyState icon={CircleCheck} title="Bugünlük aranacak kimse kalmadı" description="Yeni gecikmeler veya bozulan sözler olduğunda ajan listeyi günceller." />
        </Card>
      ) : (
        <ol className="stagger space-y-3">
          {shown.map((x, idx) => {
            const c = customers.get(x.customerId)!
            const ins = insights.get(c.id)!
            return (
              <li key={x.customerId} data-tour={idx === 0 ? 'arama' : undefined} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md sm:p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
                  <div className="flex min-w-0 flex-1 items-start gap-4">
                    <div className="flex flex-col items-center gap-1">
                      <span className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold tabular ${idx < 3 ? 'bg-brand-900 text-white' : 'bg-slate-100 text-slate-600'}`}>{idx + 1}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link to={`/musteriler/${c.id}`} className="text-[15px] font-semibold text-slate-900 hover:text-brand-700 hover:underline">{c.shortName}</Link>
                        <SegmentBadge segment={ins.segment} />
                        <span className="text-xs text-slate-400">· {memberName(c.assignedTo)}</span>
                      </div>
                      <p className="mt-0.5 text-sm text-slate-500">{c.contactName} · {c.contactTitle}</p>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {x.unreadReplyId && (
                          <Link
                            to={`/gelen-cevaplar?cevap=${x.unreadReplyId}`}
                            className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-800 ring-1 ring-inset ring-brand-200 hover:bg-brand-100"
                            title="Müşterinin işlenmemiş cevabı var; aramadan önce okuyun"
                          >
                            <Inbox className="h-3.5 w-3.5" aria-hidden /> Önce cevabı oku <ArrowRight className="h-3 w-3" aria-hidden />
                          </Link>
                        )}
                        {x.reasons.map((r) => (
                          <Badge key={r.text} tone={REASON_TONE[r.tone]} title={`+${r.points} puan`}>{r.text}</Badge>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3 border-t border-slate-100 pt-3 lg:w-[420px] lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
                    <div>
                      <p className="text-[11px] text-slate-500">Öncelik</p>
                      <p className="text-lg font-semibold tabular text-slate-900">{x.priority}</p>
                      <PriorityBar value={x.priority} />
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Vadesi geçen</p>
                      <p className="text-lg font-semibold tabular text-rose-700">{formatTLCompact(x.overdueAmount)}</p>
                      <p className="text-[11px] text-slate-400">{x.invoiceIds.length} fatura · {x.maxOverdueDays} gün</p>
                    </div>
                    <div className="flex items-center justify-end">
                      <ScoreRing score={ins.score} segment={ins.segment} size={44} />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 lg:flex-col">
                    <a href={`tel:${c.phone.replace(/\s/g, '')}`} className="inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-lg bg-brand-50 px-3.5 text-sm font-medium text-brand-800 hover:bg-brand-100 lg:flex-none">
                      <Phone className="h-4 w-4" aria-hidden /> {c.phone}
                    </a>
                    <Button variant="primary" icon={NotebookPen} onClick={() => setActive(x)} className="flex-1 lg:flex-none">Sonucu kaydet</Button>
                  </div>
                </div>
                {x.lastContactAt && (
                  <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-400">
                    <Clock className="h-3.5 w-3.5" aria-hidden /> Son temas {formatRelative(x.lastContactAt)}
                  </p>
                )}
              </li>
            )
          })}
        </ol>
      )}

      {doneToday.length > 0 && (
        <Card className="mt-6" icon={CircleCheck} title="Bugün yapılan aramalar">
          <ul className="divide-y divide-slate-100">
            {doneToday.map((l) => {
              const c = customers.get(l.customerId)!
              return (
                <li key={l.id} className="flex items-start gap-3 py-2.5">
                  <Avatar name={c.shortName} id={c.id} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900">{c.shortName} <span className="font-normal text-slate-400">· {formatTime(l.at)} · {memberName(l.byId)}</span></p>
                    <p className="text-sm text-slate-600">{l.note}</p>
                  </div>
                  <Badge tone={l.outcome === 'soz_verdi' || l.outcome === 'odedi' ? 'success' : l.outcome === 'itiraz' ? 'danger' : 'neutral'}>{OUTCOME_LABEL[l.outcome]}</Badge>
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      {active && <CallModal candidate={active} onClose={() => setActive(null)} />}
    </>
  )
}

function Stat({ icon: Icon, label, value, tone }: { icon: typeof Phone; label: string; value: string; tone: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}><Icon className="h-5 w-5" aria-hidden /></span>
      <div>
        <p className="text-xs text-slate-500">{label}</p>
        <p className="text-xl font-semibold tabular text-slate-900">{value}</p>
      </div>
    </div>
  )
}

const inputCls = 'h-9 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100'

function CallModal({ candidate, onClose }: { candidate: CallCandidate; onClose: () => void }) {
  const c = useCustomerMap().get(candidate.customerId)!
  const actions = useStore.getState()
  const [outcome, setOutcome] = useState<CallOutcome>('soz_verdi')
  const [note, setNote] = useState('')
  const [date, setDate] = useState(nextBusinessDay(addDays(todayISO(), 3)))
  const [amount, setAmount] = useState(String(Math.round(candidate.overdueAmount)))

  const save = () => {
    actions.logCall({
      customerId: c.id,
      outcome,
      note: note || OUTCOME_LABEL[outcome],
      promise: outcome === 'soz_verdi' ? { date, amount: Number(amount) || 0, invoiceIds: candidate.invoiceIds } : undefined,
    })
    if (outcome === 'tekrar_ara' || outcome === 'ulasilamadi') {
      actions.addTask({ type: 'arama', customerId: c.id, title: `${c.shortName}: tekrar ara`, dueDate: nextBusinessDay(addDays(todayISO(), 1)), assigneeId: c.assignedTo, source: 'Arama sonucu' })
    }
    toast(
      'Arama kaydedildi',
      outcome === 'soz_verdi' ? `Ödeme sözü: ${formatDate(date)} · ${formatTL(Number(amount) || 0)}` : outcome === 'tekrar_ara' || outcome === 'ulasilamadi' ? 'Yarın için arama görevi açıldı.' : OUTCOME_LABEL[outcome],
    )
    onClose()
  }

  return (
    <Modal
      open onClose={onClose} title={`Arama sonucu · ${c.shortName}`} description={`${c.contactName} · ${c.phone} · vadesi geçen ${formatTL(candidate.overdueAmount)}`}
      footer={<><Button variant="ghost" onClick={onClose}>Vazgeç</Button><Button variant="primary" icon={NotebookPen} onClick={save}>Kaydet</Button></>}
    >
      <fieldset>
        <legend className="mb-2 text-xs font-medium text-slate-500">Sonuç</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {OUTCOMES.map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => setOutcome(o.value)}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition ${outcome === o.value ? 'border-brand-400 bg-brand-50 text-brand-900 ring-2 ring-brand-100' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}
              aria-pressed={outcome === o.value}
            >
              <o.icon className="h-4 w-4" aria-hidden /> {o.label}
            </button>
          ))}
        </div>
      </fieldset>
      {outcome === 'soz_verdi' && (
        <div className="mt-4 grid gap-4 rounded-xl bg-emerald-50/60 p-3 ring-1 ring-emerald-100 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">Söz tarihi</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={`${inputCls} bg-white`} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">Tutar (₺)</span>
            <input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputCls} bg-white tabular`} />
          </label>
          <p className="text-xs text-emerald-900 sm:col-span-2">Söz kaydedilir; o tarihe kadar hatırlatma gönderilmez, tarih geçerse ajan sözü bozuldu olarak işaretleyip takip görevi açar.</p>
        </div>
      )}
      {outcome === 'itiraz' && (
        <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Detaylı itiraz kaydı için <Link to="/itirazlar" className="font-medium underline">İtirazlar</Link> ekranını kullanabilirsiniz.
        </p>
      )}
      <label className="mt-4 block">
        <span className="mb-1 block text-xs font-medium text-slate-500">Görüşme notu</span>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="Örn. Muhasebe müdürü cuma günü EFT yapılacağını söyledi." className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100" />
      </label>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-400"><Building2 className="h-3.5 w-3.5" aria-hidden /> Not müşteri kartındaki iletişim geçmişine eklenir.</p>
    </Modal>
  )
}
