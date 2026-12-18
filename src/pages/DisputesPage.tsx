import { ArrowRight, CircleCheck, Clock, FileWarning, MessageSquareWarning, Plus, Scale, ShieldAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { CustomerSelect } from '../components/domain/pickers'
import { Avatar } from '../components/ui/Avatar'
import { Badge, type BadgeTone } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Field, StatBox, inputCls, textareaCls } from '../components/ui/form'
import { Modal } from '../components/ui/Modal'
import { PageHeader } from '../components/ui/PageHeader'
import { diffDays } from '../engine/dates'
import { openAmount } from '../engine/invoices'
import { DISPUTE_REASON_LABEL } from '../engine/replyParser'
import { formatDate, formatTL, formatTLCompact, plural } from '../lib/format'
import { todayISO, useCustomerMap, useInvoiceMap } from '../store/selectors'
import { toast } from '../store/toast'
import { useStore } from '../store/useStore'
import type { Dispute, DisputeReason, DisputeStatus } from '../types'

const COLUMNS: { status: DisputeStatus; title: string; hint: string; tone: string; dot: string }[] = [
  { status: 'acik', title: 'Açık', hint: 'Henüz incelenmedi', tone: 'border-t-rose-400', dot: 'bg-rose-400' },
  { status: 'inceleniyor', title: 'İnceleniyor', hint: 'Satış / depo / kalite ile kontrol ediliyor', tone: 'border-t-amber-400', dot: 'bg-amber-400' },
  { status: 'cozuldu', title: 'Çözüldü', hint: 'Sonuçlandı, hatırlatmalar yeniden açılabilir', tone: 'border-t-emerald-400', dot: 'bg-emerald-400' },
]
const REASON_TONE: Record<DisputeReason, BadgeTone> = { fiyat: 'violet', eksik_teslimat: 'warning', kalite: 'danger', fatura_hatasi: 'info' }
const STATUS_LABEL: Record<DisputeStatus, string> = { acik: 'Açık', inceleniyor: 'İnceleniyor', cozuldu: 'Çözüldü' }

export default function DisputesPage() {
  const disputes = useStore((s) => s.disputes)
  const customers = useCustomerMap()
  const invoices = useInvoiceMap()
  const team = useStore((s) => s.team)
  const today = todayISO()
  const [editing, setEditing] = useState<Dispute | null>(null)
  const [creating, setCreating] = useState(false)

  const open = disputes.filter((d) => d.status !== 'cozuldu')
  const resolved = disputes.filter((d) => d.status === 'cozuldu' && d.resolvedAt)
  const avgResolve = resolved.length ? Math.round(resolved.reduce((s, d) => s + diffDays(d.openedAt, d.resolvedAt!), 0) / resolved.length) : 0
  const oldest = open.reduce((m, d) => Math.max(m, diffDays(d.openedAt, today)), 0)

  const byReason = useMemo(() => {
    const keys = Object.keys(DISPUTE_REASON_LABEL) as DisputeReason[]
    return keys.map((k) => ({ key: k, count: disputes.filter((d) => d.reason === k).length, amount: disputes.filter((d) => d.reason === k && d.status !== 'cozuldu').reduce((s, d) => s + d.amount, 0) })).sort((a, b) => b.count - a.count)
  }, [disputes])
  const maxReason = Math.max(1, ...byReason.map((r) => r.count))

  const move = (d: Dispute, status: DisputeStatus) => {
    if (status === 'cozuldu') return setEditing({ ...d, status })
    useStore.getState().updateDispute(d.id, { status })
    toast(`İtiraz "${STATUS_LABEL[status]}" durumuna alındı`)
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="İtirazlar"
        description="Fiyat, eksik teslimat, kalite ya da fatura hatası itirazları. Açık itirazı olan faturalar için ajan hatırlatma göndermeyi önermez; önce itirazın çözülmesi gerekir."
        actions={<Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>Yeni itiraz</Button>}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 stagger">
        <StatBox icon={MessageSquareWarning} tone="rose" label="Açık itiraz" value={open.length} hint={`${plural(open.filter((d) => d.status === 'inceleniyor').length, 'kayıt')} incelemede`} />
        <StatBox icon={Scale} tone="amber" label="İtirazdaki tutar" value={formatTLCompact(open.reduce((s, d) => s + d.amount, 0))} hint="tahsilatı bekleyen" />
        <StatBox icon={Clock} tone="brand" label="Ortalama çözüm süresi" value={resolved.length ? `${avgResolve} gün` : '—'} hint={`${resolved.length} çözülen kayıttan`} />
        <StatBox icon={ShieldAlert} tone="accent" label="En eski açık itiraz" value={open.length ? `${oldest} gün` : '—'} hint="bekleme süresi" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="grid gap-4 md:grid-cols-3">
          {COLUMNS.map((col) => {
            const items = disputes.filter((d) => d.status === col.status).sort((a, b) => (a.openedAt < b.openedAt ? -1 : 1))
            return (
              <section key={col.status} className={`flex min-w-0 flex-col rounded-2xl border border-t-4 border-slate-200/80 bg-slate-50/70 ${col.tone}`} aria-label={col.title}>
                <header className="flex items-center justify-between px-4 pb-2 pt-3">
                  <div>
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900"><span className={`h-2 w-2 rounded-full ${col.dot}`} />{col.title}</h2>
                    <p className="text-[11px] text-slate-500">{col.hint}</p>
                  </div>
                  <span className="rounded-full bg-white px-2 text-xs font-semibold tabular text-slate-600 ring-1 ring-slate-200">{items.length}</span>
                </header>
                <div className="flex flex-1 flex-col gap-2.5 p-3 pt-1">
                  {items.length === 0 && <p className="rounded-xl border border-dashed border-slate-200 px-3 py-6 text-center text-xs text-slate-400">Kayıt yok</p>}
                  {items.map((d) => {
                    const c = customers.get(d.customerId)
                    const inv = invoices.get(d.invoiceId)
                    const owner = team.find((t) => t.id === d.ownerId)
                    const age = diffDays(d.openedAt, d.resolvedAt ?? today)
                    return (
                      <article key={d.id} className="group rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-md">
                        <button type="button" onClick={() => setEditing(d)} className="block w-full text-left">
                          <p className="truncate text-sm font-semibold text-slate-900" title={c?.name}>{c?.shortName}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                            <Badge tone={REASON_TONE[d.reason]}>{DISPUTE_REASON_LABEL[d.reason]}</Badge>
                            <span className="text-xs tabular text-slate-500">{formatTL(d.amount)}</span>
                          </div>
                          <p className="mt-1 text-[11px] text-slate-400">{inv?.no}</p>
                          <p className="mt-2 line-clamp-2 text-xs text-slate-600">{d.status === 'cozuldu' && d.resolution ? `Sonuç: ${d.resolution}` : d.description}</p>
                        </button>
                        <div className="mt-3 flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-[11px] text-slate-500">
                            {owner && <Avatar name={owner.name} id={owner.id} size="xs" />}
                            {d.status === 'cozuldu' ? `${age} günde çözüldü` : <span className={age > 14 ? 'font-medium text-rose-600' : ''}>{age} gündür açık</span>}
                          </span>
                          {d.status === 'acik' && <Button size="sm" variant="ghost" iconRight={ArrowRight} onClick={() => move(d, 'inceleniyor')}>İncele</Button>}
                          {d.status === 'inceleniyor' && <Button size="sm" variant="ghost" icon={CircleCheck} className="text-emerald-700 hover:bg-emerald-50" onClick={() => move(d, 'cozuldu')}>Çöz</Button>}
                        </div>
                      </article>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>

        <Card title="Neden dağılımı" subtitle="Tüm itirazlar · kayıt sayısı" icon={FileWarning}>
          <ul className="space-y-3">
            {byReason.map((r) => (
              <li key={r.key}>
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-slate-700">{DISPUTE_REASON_LABEL[r.key]}</span>
                  <span className="font-semibold tabular text-slate-900">{r.count}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-brand-500" style={{ width: `${(r.count / maxReason) * 100}%` }} />
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">{r.amount ? `${formatTL(r.amount)} hâlâ açık` : 'açık tutar yok'}</p>
              </li>
            ))}
          </ul>
          <p className="mt-4 rounded-lg bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-500">
            İpucu: Aynı nedenin tekrar etmesi süreç sorununa işaret eder. Örneğin eksik teslimat itirazları sevkiyat kontrolüyle azaltılabilir.
          </p>
        </Card>
      </div>

      {editing && <EditDisputeModal dispute={editing} onClose={() => setEditing(null)} />}
      {creating && <NewDisputeModal onClose={() => setCreating(false)} />}
    </div>
  )
}

function EditDisputeModal({ dispute, onClose }: { dispute: Dispute; onClose: () => void }) {
  const team = useStore((s) => s.team)
  const customer = useCustomerMap().get(dispute.customerId)
  const inv = useInvoiceMap().get(dispute.invoiceId)
  const [status, setStatus] = useState<DisputeStatus>(dispute.status)
  const [ownerId, setOwnerId] = useState(dispute.ownerId)
  const [resolution, setResolution] = useState(dispute.resolution ?? '')
  const needsResolution = status === 'cozuldu' && !resolution.trim()
  const save = () => {
    useStore.getState().updateDispute(dispute.id, { status, ownerId, resolution: resolution.trim() || undefined })
    toast('İtiraz güncellendi', status === 'cozuldu' ? 'Fatura için hatırlatma akışı yeniden devreye girebilir.' : undefined)
    onClose()
  }
  return (
    <Modal
      open onClose={onClose} title={`${customer?.shortName} · ${DISPUTE_REASON_LABEL[dispute.reason]}`} description={`${inv?.no} · ${formatDate(dispute.openedAt)} tarihinde açıldı`}
      footer={<><Button variant="ghost" onClick={onClose}>Vazgeç</Button><Button variant="primary" onClick={save} disabled={needsResolution}>Kaydet</Button></>}
    >
      <div className="space-y-4">
        <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Müşterinin itirazı</p>
          <p className="mt-1">{dispute.description}</p>
          <p className="mt-2 text-xs text-slate-500">İtiraz tutarı <b className="tabular text-slate-800">{formatTL(dispute.amount)}</b>{inv && <> · faturanın açık bakiyesi <b className="tabular text-slate-800">{formatTL(openAmount(inv))}</b></>}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Durum">
            <select value={status} onChange={(e) => setStatus(e.target.value as DisputeStatus)} className={inputCls}>
              {COLUMNS.map((c) => <option key={c.status} value={c.status}>{c.title}</option>)}
            </select>
          </Field>
          <Field label="Sorumlu">
            <select value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className={inputCls}>
              {team.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </Field>
        </div>
        <Field label={status === 'cozuldu' ? 'Çözüm açıklaması (zorunlu)' : 'Çözüm notu'} hint="Örn. %3 fiyat farkı için iade faturası kesildi; kalan tutar tahsil edilecek.">
          <textarea value={resolution} onChange={(e) => setResolution(e.target.value)} rows={3} className={textareaCls} />
        </Field>
      </div>
    </Modal>
  )
}

export function NewDisputeModal({ onClose, initialCustomerId = '' }: { onClose: () => void; initialCustomerId?: string }) {
  const team = useStore((s) => s.team)
  const allInvoices = useStore((s) => s.invoices)
  const me = useStore((s) => s.settings.currentUserId)
  const [customerId, setCustomerId] = useState(initialCustomerId)
  const [invoiceId, setInvoiceId] = useState('')
  const [reason, setReason] = useState<DisputeReason>('fiyat')
  const [amount, setAmount] = useState('')
  const [description, setDescription] = useState('')
  const [ownerId, setOwnerId] = useState(me)
  const invoices = allInvoices.filter((i) => i.customerId === customerId && openAmount(i) > 0)
  const inv = invoices.find((i) => i.id === invoiceId)
  const valid = customerId && invoiceId && description.trim().length > 3 && Number(amount || (inv ? openAmount(inv) : 0)) > 0
  const save = () => {
    useStore.getState().createDispute({ customerId, invoiceId, reason, amount: Number(amount) || openAmount(inv!), description: description.trim(), ownerId })
    toast('İtiraz kaydı açıldı', 'Bu fatura için hatırlatmalar itiraz çözülene kadar durduruldu.')
    onClose()
  }
  return (
    <Modal
      open onClose={onClose} title="Yeni itiraz" description="Müşterinin faturaya itirazını kaydedin; sorumluya inceleme görevi açılır."
      footer={<><Button variant="ghost" onClick={onClose}>Vazgeç</Button><Button variant="primary" onClick={save} disabled={!valid}>İtirazı kaydet</Button></>}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Müşteri" className="sm:col-span-2"><CustomerSelect value={customerId} onChange={(id) => { setCustomerId(id); setInvoiceId('') }} /></Field>
        <Field label="Fatura">
          <select value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)} className={inputCls} disabled={!customerId}>
            <option value="">{customerId ? (invoices.length ? 'Fatura seçin' : 'Açık fatura yok') : 'Önce müşteri seçin'}</option>
            {invoices.map((i) => <option key={i.id} value={i.id}>{i.no} · {formatTL(openAmount(i))}</option>)}
          </select>
        </Field>
        <Field label="Neden">
          <select value={reason} onChange={(e) => setReason(e.target.value as DisputeReason)} className={inputCls}>
            {(Object.keys(DISPUTE_REASON_LABEL) as DisputeReason[]).map((r) => <option key={r} value={r}>{DISPUTE_REASON_LABEL[r]}</option>)}
          </select>
        </Field>
        <Field label="İtiraz edilen tutar (₺)" hint={inv ? `Boş bırakılırsa açık bakiye: ${formatTL(openAmount(inv))}` : undefined}>
          <input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputCls} tabular`} />
        </Field>
        <Field label="Sorumlu">
          <select value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className={inputCls}>
            {team.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </Field>
        <Field label="Açıklama" className="sm:col-span-2">
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className={textareaCls} placeholder="Müşteri ne diyor? Örn. 200 koli eksik teslim edildiğini bildirdi." />
        </Field>
      </div>
    </Modal>
  )
}

