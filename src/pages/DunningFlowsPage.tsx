import { Braces, FileText, Mail, MessageCircle, MessageSquareText, Phone, Plus, RotateCcw, Trash2, Workflow, TriangleAlert } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { MessagePreview } from '../components/domain/MessagePreview'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Field, inputCls, textareaCls } from '../components/ui/form'
import { Modal } from '../components/ui/Modal'
import { PageHeader } from '../components/ui/PageHeader'
import { Segmented } from '../components/ui/Segmented'
import { DUNNING_ACTION_LABEL } from '../engine/dunning'
import { openAmount } from '../engine/invoices'
import { SEGMENT_INFO } from '../engine/scoring'
import { generateMessage, TONE_LABEL } from '../engine/templates'
import { todayISO, useInsights } from '../store/selectors'
import { toast } from '../store/toast'
import { useStore } from '../store/useStore'
import type { Channel, DunningAction, DunningStep, Segment, Tone } from '../types'

const SEGMENTS: Segment[] = ['A', 'B', 'C', 'D']
const CHANNEL_LABEL: Record<Channel, string> = { email: 'E-posta', whatsapp: 'WhatsApp', sms: 'SMS' }
const PLACEHOLDERS: { key: string; hint: string }[] = [
  { key: 'yetkili', hint: 'Yetkili kişinin adı' },
  { key: 'musteri', hint: 'Müşteri unvanı' },
  { key: 'fatura_no', hint: 'En eski fatura no' },
  { key: 'tutar', hint: 'Açık tutar' },
  { key: 'vade', hint: 'Vade tarihi' },
  { key: 'gecikme_gun', hint: 'Gecikme günü' },
  { key: 'kalan_gun', hint: 'Vadeye kalan gün' },
  { key: 'fatura_sayisi', hint: 'Fatura sayısı' },
  { key: 'fatura_listesi', hint: 'Fatura numaraları' },
  { key: 'soz_tarihi', hint: 'Ödeme sözü tarihi' },
  { key: 'gonderen', hint: 'İmza' },
]
const stepIcon = (s: DunningStep) => (s.action === 'arama' ? Phone : s.action === 'resmi_yazi' ? FileText : s.channel === 'email' ? Mail : s.channel === 'sms' ? MessageSquareText : MessageCircle)
const offsetLabel = (d: number) => (d === 0 ? 'Vade günü' : d < 0 ? `Vadeden ${-d} gün önce` : `Vade +${d} gün`)
const STEP_TONE: Record<DunningAction, string> = { mesaj: 'from-cyan-400 to-brand-500', arama: 'from-amber-400 to-orange-500', resmi_yazi: 'from-fuchsia-400 to-violet-600' }

export default function DunningFlowsPage() {
  const flows = useStore((s) => s.flows)
  const insights = useInsights()
  const [seg, setSeg] = useState<Segment>('B')
  const [confirmReset, setConfirmReset] = useState(false)
  const flow = flows.find((f) => f.segment === seg)!
  const counts = useMemo(() => Object.fromEntries(SEGMENTS.map((s) => [s, [...insights.values()].filter((i) => i.segment === s).length])) as Record<Segment, number>, [insights])

  return (
    <div className="space-y-5">
      <PageHeader
        title="Hatırlatma akışları"
        description="Her segment için vadeye göre hangi gün, hangi kanaldan ve hangi tonda iletişim kurulacağı. Ajan her sabah açık faturalar için sıradaki adımı bulur: mesaj adımlarında taslak hazırlar (onayınızı bekler), arama adımlarında arama listesine ekler."
        actions={<Button variant="ghost" icon={RotateCcw} onClick={() => setConfirmReset(true)}>Varsayılana döndür</Button>}
      />

      <Card flush>
        <div className="border-b border-slate-100 p-4">
          <Segmented value={seg} onChange={setSeg} ariaLabel="Segment" options={SEGMENTS.map((s) => ({ value: s, label: SEGMENT_INFO[s].label, count: counts[s] }))} />
          <p className="mt-2 text-xs text-slate-500">{SEGMENT_INFO[seg].description} · {counts[seg]} müşteri bu akışta.</p>
        </div>
        <FlowTimeline steps={flow.steps} />
        <div className="space-y-2 border-t border-slate-100 p-4">
          {flow.steps.map((st) => <StepEditor key={st.id} segment={seg} step={st} />)}
          <Button variant="secondary" icon={Plus} onClick={() => useStore.getState().addFlowStep(seg)}>Adım ekle</Button>
        </div>
      </Card>

      <TemplatesEditor />

      <Modal open={confirmReset} onClose={() => setConfirmReset(false)} size="sm" title="Varsayılana döndürülsün mü?" description="Tüm segment akışları ve mesaj şablonları ilk hâline döner."
        footer={<><Button variant="ghost" onClick={() => setConfirmReset(false)}>Vazgeç</Button><Button variant="danger" onClick={() => { useStore.getState().resetFlowsAndTemplates(); setConfirmReset(false); toast('Akışlar ve şablonlar sıfırlandı') }}>Döndür</Button></>}>
        <p className="text-sm text-slate-600">Bu işlem denetim kaydına yazılır.</p>
      </Modal>
    </div>
  )
}

function FlowTimeline({ steps }: { steps: DunningStep[] }) {
  const min = Math.min(-7, ...steps.map((s) => s.offsetDays)) - 2
  const max = Math.max(30, ...steps.map((s) => s.offsetDays)) + 3
  const pos = (d: number) => ((d - min) / (max - min)) * 100
  return (
    <div className="overflow-x-auto px-4 py-6 scrollbar-thin">
      <div className="relative mx-6 h-32 min-w-[640px]">
        <div className="absolute inset-x-0 top-[50px] h-1 rounded-full bg-gradient-to-r from-emerald-200 via-amber-200 to-rose-300" />
        <div className="absolute top-0 flex -translate-x-1/2 flex-col items-center" style={{ left: `${pos(0)}%` }}>
          <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-white">VADE</span>
          <span className="mt-1 h-10 w-0.5 bg-slate-900" />
        </div>
        {steps.map((s, i) => {
          const Icon = stepIcon(s)
          return (
            <div key={s.id} className="absolute top-[34px] flex -translate-x-1/2 flex-col items-center" style={{ left: `${pos(s.offsetDays)}%` }}>
              <span className={`flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br text-white shadow-md ring-4 ring-white ${STEP_TONE[s.action]}`} title={s.label}>
                <Icon className="h-4 w-4" aria-hidden />
              </span>
              <span className={`mt-1.5 whitespace-nowrap text-[10.5px] font-medium tabular text-slate-600 ${i % 2 ? 'translate-y-4' : ''}`}>{s.offsetDays > 0 ? `+${s.offsetDays}` : s.offsetDays} gün</span>
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex flex-wrap gap-4 px-6 text-[11px] text-slate-500">
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-gradient-to-br from-cyan-400 to-brand-500" /> Mesaj (taslak + onay)</span>
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-gradient-to-br from-amber-400 to-orange-500" /> Telefonla arama</span>
        <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-gradient-to-br from-fuchsia-400 to-violet-600" /> Resmi yazı</span>
      </div>
    </div>
  )
}

function StepEditor({ segment, step }: { segment: Segment; step: DunningStep }) {
  const templates = useStore((s) => s.templates)
  const upd = (patch: Partial<DunningStep>) => useStore.getState().updateFlowStep(segment, step.id, patch)
  const Icon = stepIcon(step)
  return (
    <div className="grid items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 md:grid-cols-[36px_minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,1.4fr)_36px]">
      <span className={`hidden h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br text-white md:flex ${STEP_TONE[step.action]}`}><Icon className="h-4 w-4" /></span>
      <label className="flex items-center gap-2 text-xs text-slate-500">
        <span className="whitespace-nowrap">Vade</span>
        <input type="number" value={step.offsetDays} min={-30} max={120} onChange={(e) => upd({ offsetDays: Math.max(-30, Math.min(120, Math.round(+e.target.value || 0))) })} className={`${inputCls} w-20 tabular`} aria-label="Vadeye göre gün" />
        <span className="whitespace-nowrap">gün</span>
      </label>
      <select value={step.action} onChange={(e) => { const action = e.target.value as DunningAction; upd({ action, channel: action === 'arama' ? undefined : step.channel ?? (action === 'resmi_yazi' ? 'email' : 'whatsapp'), tone: action === 'resmi_yazi' ? 'resmi' : step.tone }) }} className={inputCls} aria-label="Adım türü">
        {(Object.keys(DUNNING_ACTION_LABEL) as DunningAction[]).map((a) => <option key={a} value={a}>{DUNNING_ACTION_LABEL[a]}</option>)}
      </select>
      <select value={step.channel ?? ''} disabled={step.action === 'arama'} onChange={(e) => upd({ channel: e.target.value as Channel })} className={`${inputCls} disabled:bg-slate-50 disabled:text-slate-400`} aria-label="Kanal">
        {step.action === 'arama' ? <option value="">Telefon</option> : (Object.keys(CHANNEL_LABEL) as Channel[]).map((c) => <option key={c} value={c}>{CHANNEL_LABEL[c]}</option>)}
      </select>
      <select value={step.tone} onChange={(e) => upd({ tone: e.target.value as Tone })} className={inputCls} aria-label="Ton">
        {(Object.keys(TONE_LABEL) as Tone[]).map((t) => <option key={t} value={t}>{TONE_LABEL[t]}</option>)}
      </select>
      <select value={step.templateId} onChange={(e) => upd({ templateId: e.target.value })} className={inputCls} aria-label="Şablon">
        {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
      <button type="button" onClick={() => useStore.getState().removeFlowStep(segment, step.id)} className="justify-self-end rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label={`${offsetLabel(step.offsetDays)} adımını sil`}>
        <Trash2 className="h-4 w-4" />
      </button>
      <p className="text-[11px] text-slate-400 md:col-span-6 md:col-start-2">{offsetLabel(step.offsetDays)} · {DUNNING_ACTION_LABEL[step.action]}{step.channel && step.action !== 'arama' ? ` · ${CHANNEL_LABEL[step.channel]}` : ''}</p>
    </div>
  )
}

function TemplatesEditor() {
  const templates = useStore((s) => s.templates)
  const customers = useStore((s) => s.customers)
  const invoices = useStore((s) => s.invoices)
  const sender = useStore((s) => s.settings.senderSignature)
  const [id, setId] = useState(templates[0].id)
  const tpl = templates.find((t) => t.id === id) ?? templates[0]
  const [customerId, setCustomerId] = useState(customers[0].id)
  const [channel, setChannel] = useState<Channel>('whatsapp')
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const customer = customers.find((c) => c.id === customerId)!
  const sample = invoices.filter((i) => i.customerId === customerId && openAmount(i) > 0)
  const preview = generateMessage({ customer, invoices: sample.length ? sample : invoices.filter((i) => i.customerId === customerId).slice(-1), today: todayISO(), sender, promiseDate: todayISO(), promiseAmount: sample[0] ? openAmount(sample[0]) : undefined }, tpl.tone, channel, templates, tpl.id)
  const unknown = [...new Set([...(tpl.body + (tpl.subject ?? '')).matchAll(/\{([^}]*)\}/g)].map((m) => m[1]))].filter((k) => !PLACEHOLDERS.some((p) => p.key === k))
  const update = (patch: Parameters<ReturnType<typeof useStore.getState>['updateTemplate']>[1]) => useStore.getState().updateTemplate(tpl.id, patch)

  const insert = (key: string) => {
    const el = bodyRef.current
    const token = `{${key}}`
    if (!el) return update({ body: tpl.body + token })
    const start = el.selectionStart ?? tpl.body.length
    const end = el.selectionEnd ?? start
    update({ body: tpl.body.slice(0, start) + token + tpl.body.slice(end) })
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(start + token.length, start + token.length) })
  }

  return (
    <Card title="Mesaj şablonları" subtitle="Değişiklikler anında kaydedilir; yeni taslaklar güncel şablonla üretilir" icon={Workflow}>
      <div className="grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)_minmax(0,1fr)]">
        <ul className="flex gap-1.5 overflow-x-auto lg:flex-col scrollbar-thin" role="tablist" aria-label="Şablonlar">
          {templates.map((t) => (
            <li key={t.id} className="shrink-0">
              <button type="button" role="tab" aria-selected={t.id === id} onClick={() => setId(t.id)} className={`w-full rounded-lg px-3 py-2 text-left text-sm transition ${t.id === id ? 'bg-brand-50 font-medium text-brand-800 ring-1 ring-brand-200' : 'text-slate-600 hover:bg-slate-50'}`}>
                {t.name}
                <span className="block text-[11px] font-normal text-slate-400">{TONE_LABEL[t.tone]}</span>
              </button>
            </li>
          ))}
        </ul>

        <div className="min-w-0 space-y-3">
          <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
            <Field label="Şablon adı"><input value={tpl.name} onChange={(e) => update({ name: e.target.value })} className={inputCls} /></Field>
            <Field label="Ton">
              <select value={tpl.tone} onChange={(e) => update({ tone: e.target.value as Tone })} className={inputCls}>
                {(Object.keys(TONE_LABEL) as Tone[]).map((t) => <option key={t} value={t}>{TONE_LABEL[t]}</option>)}
              </select>
            </Field>
          </div>
          <Field label="E-posta konusu"><input value={tpl.subject ?? ''} onChange={(e) => update({ subject: e.target.value })} className={inputCls} /></Field>
          <Field label="Mesaj metni">
            <textarea ref={bodyRef} value={tpl.body} onChange={(e) => update({ body: e.target.value })} rows={8} className={`${textareaCls} font-[inherit] leading-relaxed`} />
          </Field>
          <div>
            <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-500"><Braces className="h-3.5 w-3.5" /> Alan ekle (imlecin olduğu yere)</p>
            <div className="flex flex-wrap gap-1.5">
              {PLACEHOLDERS.map((p) => (
                <button key={p.key} type="button" onClick={() => insert(p.key)} title={p.hint} className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[11px] text-slate-600 hover:bg-brand-100 hover:text-brand-800">{`{${p.key}}`}</button>
              ))}
            </div>
          </div>
          {unknown.length > 0 && <p className="flex items-start gap-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800"><TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />Tanınmayan alan: {unknown.map((u) => `{${u}}`).join(', ')} — mesajda olduğu gibi görünür.</p>}
          <p className="text-[11px] text-slate-400">Tehdit içeren ifadeler (ör. "icra", "haciz") onay kuyruğunda engellenir; yasal süreç ancak hukuk birimi kararıyla başlatılır.</p>
        </div>

        <div className="min-w-0 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Önizleme müşterisi">
              <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className={inputCls}>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.shortName}</option>)}
              </select>
            </Field>
            <Field label="Kanal">
              <select value={channel} onChange={(e) => setChannel(e.target.value as Channel)} className={inputCls}>
                {(Object.keys(CHANNEL_LABEL) as Channel[]).map((c) => <option key={c} value={c}>{CHANNEL_LABEL[c]}</option>)}
              </select>
            </Field>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500"><Badge tone="info">Canlı önizleme</Badge> {customer.shortName} · {sample.length} açık fatura</div>
          <MessagePreview channel={channel} subject={preview.subject} body={preview.body} customer={customer} sender={sender} />
        </div>
      </div>
    </Card>
  )
}

