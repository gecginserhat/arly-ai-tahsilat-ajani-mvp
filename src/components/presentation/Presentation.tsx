/**
 * Sunum modu: jüri/demo için tek düğmeyle ilerleyen 6 adımlı senaryo.
 * Yalnızca "müşteri cevabı geldi" ve "bankaya havale düştü" simülasyondur; okuma, söz kaydı,
 * eşleştirme, sözün kapanması ve taslağın geri çekilmesi uygulamanın gerçek kural motoruyla çalışır.
 */
import { ChevronDown, ChevronUp, FlaskConical, Play, Presentation as PresentationIcon, X } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { create } from 'zustand'
import { checkCompliance, hasBlocking } from '../../engine/compliance'
import { addDays, nextBusinessDay } from '../../engine/dates'
import { draftHold } from '../../engine/dunning'
import { openAmount, round2 } from '../../engine/invoices'
import { describeOutcome, type MatchOutcome } from '../../engine/reconcile'
import { REPLY_LABEL } from '../../engine/replyParser'
import { formatDateTR, formatTLPlain } from '../../engine/text'
import { demoNow } from '../../lib/demoClock'
import { useOnboarding } from '../../store/onboarding'
import { todayISO } from '../../store/selectors'
import { toast } from '../../store/toast'
import { useStore } from '../../store/useStore'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'

interface ScenarioCtx {
  customerId: string
  draftId: string
  invoiceIds: string[]
  replyId?: string
  promiseId?: string
  txId?: string
  outcome?: MatchOutcome
}

interface PresentationState {
  step: number | null
  ctx?: ScenarioCtx
  picking: boolean
  minimized: boolean
  open: () => void
  close: () => void
  start: (ctx: ScenarioCtx) => void
  set: (patch: Partial<Pick<PresentationState, 'step' | 'ctx' | 'minimized' | 'picking'>>) => void
}

export const usePresentation = create<PresentationState>((set) => ({
  step: null,
  picking: false,
  minimized: false,
  open: () => set({ picking: true }),
  close: () => set({ step: null, ctx: undefined, picking: false, minimized: false }),
  start: (ctx) => set({ step: 0, ctx, picking: false, minimized: false }),
  set: (patch) => set(patch),
}))

/** Senaryo için uygun taslak: kurala takılmayan, engeli olmayan, açık faturası olan ilk taslak */
function pickScenario(): ScenarioCtx | undefined {
  const s = useStore.getState()
  const today = todayISO()
  const now = demoNow()
  const d = s.drafts
    .filter((x) => x.status === 'bekliyor')
    .find((x) => {
      if (draftHold(x.customerId, { promises: s.promises, replies: s.replies, tasks: s.tasks, today })) return false
      const issues = checkCompliance({ body: x.body, channel: x.channel, customerId: x.customerId, invoiceIds: x.invoiceIds, now, settings: s.settings, messages: s.messages, disputes: s.disputes, promises: s.promises })
      if (hasBlocking(issues)) return false
      return x.invoiceIds.some((id) => openAmount(s.invoices.find((i) => i.id === id)!) > 0)
    })
  if (!d) return undefined
  const invoiceIds = d.invoiceIds.filter((id) => openAmount(s.invoices.find((i) => i.id === id)!) > 0)
  return { customerId: d.customerId, draftId: d.id, invoiceIds }
}

interface Step {
  title: string
  body: (ctx: ScenarioCtx) => string
  action: string
  simulated?: boolean
  run?: (ctx: ScenarioCtx) => { ctx?: Partial<ScenarioCtx>; to: string }
}

const data = () => useStore.getState()
const customerOf = (ctx: ScenarioCtx) => data().customers.find((c) => c.id === ctx.customerId)!
const invoicesOf = (ctx: ScenarioCtx) => data().invoices.filter((i) => ctx.invoiceIds.includes(i.id))
const totalOf = (ctx: ScenarioCtx) => round2(invoicesOf(ctx).reduce((s, i) => s + openAmount(i), 0))

const STEPS: Step[] = [
  {
    title: 'Senaryo: bir alacağın yolculuğu',
    body: (ctx) =>
      `${customerOf(ctx).shortName} örneğinde Arly'nin bir alacağı baştan sona nasıl takip ettiğini 6 adımda göreceksiniz. Müşteri cevabı ve banka havalesi simülasyondur; okuma, söz kaydı, eşleştirme ve sonrası uygulamanın kural motoruyla gerçekten çalışır.`,
    action: 'Başla',
    run: (ctx) => ({ to: `/onay-kuyrugu?taslak=${ctx.draftId}` }),
  },
  {
    title: '1 · Ajan taslağı hazırladı',
    body: (ctx) => {
      const inv = invoicesOf(ctx)
      return `${customerOf(ctx).shortName} için ${inv.length} faturalık (${formatTLPlain(totalOf(ctx))}) hatırlatma taslağı onay bekliyor. Uyum kontrolünden geçti; yine de onaysız gitmez. Siz onaylamadan önce müşteri yazıyor…`
    },
    action: 'Müşteri cevabı gelsin',
    simulated: true,
    run: (ctx) => {
      const nos = invoicesOf(ctx).map((i) => i.no).join(', ')
      const date = nextBusinessDay(addDays(todayISO(), 2))
      const body = `Merhaba, ${nos} numaralı ${ctx.invoiceIds.length > 1 ? 'faturaların' : 'faturanın'} ${formatTLPlain(totalOf(ctx))} tutarındaki ödemesini ${formatDateTR(date)} tarihinde havale ile yapacağız. İyi çalışmalar.`
      const replyId = data().simulateIncomingReply({ customerId: ctx.customerId, body, channel: 'whatsapp', invoiceIds: ctx.invoiceIds })
      return { ctx: { replyId }, to: `/gelen-cevaplar?cevap=${replyId}` }
    },
  },
  {
    title: '2 · Ajan cevabı okudu',
    body: (ctx) => {
      const r = data().replies.find((x) => x.id === ctx.replyId)
      if (!r) return 'Cevap bulunamadı.'
      const x = r.agent.extracted
      const parts = [x.date && `tarih ${formatDateTR(x.date)}`, x.amount && `tutar ${formatTLPlain(x.amount)}`].filter(Boolean).join(', ')
      return `Kural motoru mesajı "${REPLY_LABEL[r.agent.label]}" olarak sınıfladı${parts ? ` (${parts})` : ''}, güven %${Math.round(r.agent.confidence * 100)}. Önerisi: ${r.agent.suggestedAction} Kaydı siz onaylarsınız.`
    },
    action: 'Sözü kaydet (insan onayı)',
    run: (ctx) => {
      const s = data()
      const r = s.replies.find((x) => x.id === ctx.replyId)!
      const promiseId = s.createPromise({
        customerId: ctx.customerId, invoiceIds: ctx.invoiceIds,
        promisedDate: r.agent.extracted.date ?? nextBusinessDay(addDays(todayISO(), 2)),
        amount: r.agent.extracted.amount ?? totalOf(ctx), source: r.channel, note: r.body.slice(0, 120),
      })
      s.resolveReply(r.id, 'Ödeme sözü kaydedildi')
      return { ctx: { promiseId }, to: '/odeme-sozleri' }
    },
  },
  {
    title: '3 · Söz kayda geçti',
    body: (ctx) => {
      const p = data().promises.find((x) => x.id === ctx.promiseId)
      return p
        ? `${formatDateTR(p.promisedDate)} tarihli ${formatTLPlain(p.amount)} söz bekleyen sözlere eklendi. 30 günlük nakit tahmini buna göre güncellendi; ajan o tarihe kadar bu müşteriye yeni hatırlatma hazırlamaz.`
        : 'Söz kaydı bulunamadı.'
    },
    action: 'Bankaya havale düşsün',
    simulated: true,
    run: (ctx) => {
      const c = customerOf(ctx)
      const p = data().promises.find((x) => x.id === ctx.promiseId)
      const first = invoicesOf(ctx)[0]
      const txId = data().simulateBankTransaction({
        amount: p?.amount ?? totalOf(ctx),
        description: `HAVALE ${first?.no ?? ''} FT ODEMESI`,
        senderName: c.name.toLocaleUpperCase('tr-TR'),
      })
      return { ctx: { txId }, to: `/banka-mutabakati?hareket=${txId}` }
    },
  },
  {
    title: '4 · Ajan eşleşme önerdi',
    body: (ctx) => {
      const t = data().bankTransactions.find((x) => x.id === ctx.txId)
      return t
        ? `Bankaya ${formatTLPlain(t.amount)} geldi (vurgulu kart). Ajan açıklamadaki fatura numarası, tutar ve gönderen unvanından ${customerOf(ctx).shortName} faturasını önerdi. Eşleştirmeyi siz onaylarsınız.`
        : 'Banka hareketi bulunamadı.'
    },
    action: 'Eşleştir (insan onayı)',
    run: (ctx) => {
      const outcome = data().matchBankTx(ctx.txId!, ctx.invoiceIds)
      return { ctx: { outcome }, to: `/onay-kuyrugu?taslak=${ctx.draftId}` }
    },
  },
  {
    title: '5 · Ajan takibi kapattı',
    body: (ctx) => {
      const d = data().drafts.find((x) => x.id === ctx.draftId)
      const summary = ctx.outcome ? describeOutcome(ctx.outcome) : ''
      return `${summary ? `Ajan: ${summary} ` : ''}${d?.status === 'geri_cekildi' ? 'Bekleyen hatırlatma gönderilmeden geri çekildi; müşteri ödediği borç için mesaj almadı.' : ''}`.trim()
    },
    action: 'Denetim kaydını gör',
    run: () => ({ to: '/denetim-kaydi' }),
  },
  {
    title: '6 · Her adım kayıtlı',
    body: () => 'Denetim kaydında ajanın, sizin ve simülasyonun yaptığı her işlem saatiyle görünür. Senaryoyu baştan oynatmak için Ayarlar → Örnek veriyi sıfırla.',
    action: 'Bitir',
  },
]

/** Üst çubuktaki "Sunum" düğmesinin açtığı başlangıç penceresi + adım paneli */
export function Presentation() {
  const { step, ctx, picking, minimized } = usePresentation()
  const pres = usePresentation.getState()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  const begin = (reset: boolean) => {
    if (reset) useStore.getState().resetDemo()
    useOnboarding.getState().endTour(false)
    const c = pickScenario()
    if (!c) {
      pres.close()
      toast('Senaryo için uygun taslak yok', 'Ayarlar → Örnek veriyi sıfırla ile başlangıç verisine dönün ve tekrar deneyin.', 'uyari')
      return
    }
    pres.start(c)
    navigate('/')
  }

  if (picking) {
    return (
      <Modal
        open onClose={pres.close} size="sm" title="Sunum modu"
        description="Bir alacağın yolculuğunu 6 adımda gösteren hazır senaryo. Müşteri cevabı ve banka havalesi simülasyondur; geri kalan her şey uygulamanın kural motoruyla çalışır."
        footer={<>
          <Button variant="ghost" onClick={() => begin(false)}>Mevcut veriyle</Button>
          <Button variant="primary" icon={Play} onClick={() => begin(true)}>Veriyi sıfırla ve başla</Button>
        </>}
      >
        <p className="text-sm text-slate-600">Temiz bir gösterim için örnek veriyi sıfırlamanız önerilir. Senaryo örnek veriye yeni kayıtlar ekler ve her adım denetim kaydına yazılır.</p>
      </Modal>
    )
  }
  if (step === null || !ctx) return null

  const s = STEPS[step]
  const last = step === STEPS.length - 1
  const go = () => {
    if (last) {
      pres.close()
      toast('Sunum tamamlandı', 'Senaryoyu baştan oynatmak için üst çubuktaki Sunum düğmesini kullanın.', 'bilgi')
      return
    }
    setBusy(true)
    const res = s.run?.(ctx)
    pres.set({ step: step + 1, ctx: { ...ctx, ...(res?.ctx ?? {}) }, minimized: false })
    if (res?.to) navigate(res.to)
    window.setTimeout(() => setBusy(false), 350)
  }

  return (
    <section
      role="region"
      aria-label="Sunum senaryosu"
      className="fixed inset-x-3 top-2 z-[65] mx-auto max-w-md rounded-2xl bg-white shadow-2xl ring-1 ring-brand-200 lg:inset-x-auto lg:bottom-5 lg:left-[292px] lg:top-auto lg:w-[380px]"
    >
      <header className="flex items-center justify-between gap-2 rounded-t-2xl bg-night-950 px-4 py-2.5 text-white">
        <span className="flex items-center gap-2 text-xs font-semibold">
          <PresentationIcon className="h-4 w-4 text-brand-300" aria-hidden /> Sunum modu · {step}/{STEPS.length - 1}
        </span>
        <span className="flex items-center gap-1">
          <button type="button" onClick={() => pres.set({ minimized: !minimized })} className="rounded p-1 text-brand-200 hover:bg-white/10 hover:text-white" aria-label={minimized ? 'Paneli aç' : 'Paneli küçült'} aria-expanded={!minimized}>
            {minimized ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          <button type="button" onClick={pres.close} className="rounded p-1 text-brand-200 hover:bg-white/10 hover:text-white" aria-label="Sunumu kapat">
            <X className="h-4 w-4" />
          </button>
        </span>
      </header>
      {!minimized && (
        <div className="p-4">
          <div className="flex gap-1" aria-hidden>
            {STEPS.map((_, i) => <span key={i} className={`h-1 flex-1 rounded-full ${i <= step ? 'bg-brand-500' : 'bg-slate-200'}`} />)}
          </div>
          <h2 className="mt-3 text-sm font-semibold text-slate-900">{s.title}</h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-600" aria-live="polite">{s.body(ctx)}</p>
          <div className="mt-3 flex items-center justify-between gap-2">
            {s.simulated ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900 ring-1 ring-amber-200">
                <FlaskConical className="h-3 w-3" aria-hidden /> Sonraki adım simülasyon
              </span>
            ) : <span />}
            <Button size="sm" variant="primary" onClick={go} disabled={busy}>{s.action}</Button>
          </div>
        </div>
      )}
    </section>
  )
}
