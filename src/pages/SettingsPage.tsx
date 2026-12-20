import {
  Bot, Clock, Database, Download, Eye, EyeOff, GraduationCap, KeyRound, MonitorPlay, ListChecks, PlayCircle, Loader2, PlugZap, RotateCcw, Save, Scale, ShieldCheck, Sparkles, Trash2, TriangleAlert, UserRound,
} from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { HowItWorksBox } from '../components/domain/HowItWorks'
import { usePresentation } from '../components/presentation/Presentation'
import { Avatar } from '../components/ui/Avatar'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Field, inputCls } from '../components/ui/form'
import { Modal } from '../components/ui/Modal'
import { PageHeader } from '../components/ui/PageHeader'
import { ROLE_LABEL } from '../data/customers'
import { AI_MODELS, DEFAULT_AI_MODEL } from '../engine/ai'
import { nextSendSlot } from '../engine/compliance'
import { formatDateTime } from '../lib/format'
import { useOnboarding } from '../store/onboarding'
import { toast } from '../store/toast'
import { useStore } from '../store/useStore'
import type { Settings } from '../types'
import { demoNow } from '../lib/demoClock'

type RuleKeys = 'sendWindowStart' | 'sendWindowEnd' | 'weekdaysOnly' | 'maxMessagesPerWeek' | 'minHoursBetween' | 'senderSignature'

export default function SettingsPage() {
  return (
    <div className="space-y-5">
      <PageHeader
        title="Ayarlar ve uyum"
        description="Ajanın ne zaman, ne sıklıkla ve hangi dille iletişim kurabileceğini buradan belirlersiniz. Kurallar onay ekranında her mesaja uygulanır."
      />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-5">
          <RulesCard />
          <div data-tour="yapay-zeka" className="space-y-3">
            <HowItWorksBox />
            <AiCard />
          </div>
        </div>
        <div className="min-w-0 space-y-5">
          <GuideCard />
          <UserCard />
          <ComplianceCard />
          <DataCard />
        </div>
      </div>
    </div>
  )
}

// ───────────────────────── Gönderim kuralları ─────────────────────────

function RulesCard() {
  const settings = useStore((s) => s.settings)
  const updateSettings = useStore((s) => s.updateSettings)
  const pick = (s: Settings) => ({
    sendWindowStart: s.sendWindowStart, sendWindowEnd: s.sendWindowEnd, weekdaysOnly: s.weekdaysOnly,
    maxMessagesPerWeek: s.maxMessagesPerWeek, minHoursBetween: s.minHoursBetween, senderSignature: s.senderSignature,
  })
  const [form, setForm] = useState<Pick<Settings, RuleKeys>>(() => pick(settings))
  const saved = pick(settings)
  const dirty = (Object.keys(form) as RuleKeys[]).some((k) => form[k] !== saved[k])
  const windowInvalid = form.sendWindowStart >= form.sendWindowEnd
  const set = <K extends RuleKeys>(k: K, v: Settings[K]) => setForm((f) => ({ ...f, [k]: v }))

  const slot = useMemo(() => nextSendSlot(demoNow(), { ...settings, ...form }), [settings, form])

  const save = () => {
    if (windowInvalid) return
    const patch = Object.fromEntries((Object.keys(form) as RuleKeys[]).filter((k) => form[k] !== saved[k]).map((k) => [k, form[k]])) as Partial<Settings>
    updateSettings(patch)
    toast('Gönderim kuralları kaydedildi', 'Yeni kurallar onay kuyruğundaki tüm taslaklara uygulanır.')
  }

  return (
    <Card icon={Clock} title="Gönderim kuralları" subtitle="Onaylanan mesajlar yalnız bu sınırlar içinde gönderilir">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Gönderim başlangıcı">
            <input type="time" value={form.sendWindowStart} onChange={(e) => set('sendWindowStart', e.target.value)} className={`${inputCls} min-w-0`} />
          </Field>
          <Field label="Gönderim bitişi">
            <input type="time" value={form.sendWindowEnd} onChange={(e) => set('sendWindowEnd', e.target.value)} className={`${inputCls} min-w-0`} />
          </Field>
        </div>
        <div className="flex items-end">
          <Toggle checked={form.weekdaysOnly} onChange={(v) => set('weekdaysOnly', v)} label="Yalnız hafta içi gönder" hint="Cumartesi ve pazar mesajlar pazartesiye kalır" />
        </div>
        <Field label="Müşteri başına haftada en fazla mesaj" hint="Aynı müşteriye 7 gün içinde gidebilecek hatırlatma sayısı">
          <input type="number" min={1} max={7} value={form.maxMessagesPerWeek} onChange={(e) => set('maxMessagesPerWeek', clamp(Number(e.target.value), 1, 7))} className={inputCls} />
        </Field>
        <Field label="İki mesaj arası en az (saat)" hint="Bu süre dolmadan yeni mesaj planlanır, gönderilmez">
          <input type="number" min={0} max={168} step={12} value={form.minHoursBetween} onChange={(e) => set('minHoursBetween', clamp(Number(e.target.value), 0, 168))} className={inputCls} />
        </Field>
        <Field label="Gönderen imzası" hint="Şablonlardaki {gonderen} alanına yazılır" className="sm:col-span-2">
          <input value={form.senderSignature} onChange={(e) => set('senderSignature', e.target.value)} className={inputCls} maxLength={80} />
        </Field>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <p className={`text-xs ${windowInvalid ? 'text-rose-600' : 'text-slate-500'}`}>
          {windowInvalid
            ? 'Bitiş saati başlangıçtan sonra olmalı.'
            : slot
              ? <>Şu an onaylanan bir mesaj <span className="font-semibold text-slate-700">{formatDateTime(slot.toISOString())}</span> için planlanır.</>
              : <>Şu an gönderim penceresi <span className="font-semibold text-emerald-700">açık</span>; onaylanan mesaj hemen gider.</>}
        </p>
        <div className="flex gap-2">
          {dirty && <Button variant="ghost" onClick={() => setForm(saved)}>Vazgeç</Button>}
          <Button variant="primary" icon={Save} onClick={save} disabled={!dirty || windowInvalid}>Kaydet</Button>
        </div>
      </div>
    </Card>
  )
}

// ───────────────────────── Yapay zekâ ─────────────────────────

function AiCard() {
  const settings = useStore((s) => s.settings)
  const updateSettings = useStore((s) => s.updateSettings)
  const [key, setKey] = useState('')
  const [show, setShow] = useState(false)
  const [testing, setTesting] = useState(false)
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const hasKey = settings.apiKey.trim().length > 0
  const model = settings.aiModel || DEFAULT_AI_MODEL

  const saveKey = () => {
    const k = key.trim()
    if (!k) return
    updateSettings({ apiKey: k })
    setKey('')
    setStatus(null)
    toast('API anahtarı bu tarayıcıya kaydedildi', 'Anahtar yalnız bu cihazın yerel deposunda tutulur.', 'bilgi')
  }
  const removeKey = () => {
    updateSettings({ apiKey: '', aiEnabled: false })
    setStatus(null)
    toast('API anahtarı silindi', 'Yapay zekâ kapatıldı; ajan kural tabanlı çalışıyor.', 'bilgi')
  }
  const toggle = (v: boolean) => {
    updateSettings({ aiEnabled: v })
    toast(v ? 'Yapay zekâ açıldı' : 'Yapay zekâ kapatıldı', v ? 'Onay kuyruğu ve gelen cevaplarda "Yapay zekâ ile" düğmeleri görünür.' : 'Ajan kural tabanlı çalışmaya devam ediyor.', 'bilgi')
  }
  const test = async () => {
    setTesting(true)
    setStatus(null)
    try {
      const { testConnection } = await import('../lib/claude')
      const name = await testConnection(settings)
      setStatus({ ok: true, text: `Bağlantı başarılı · ${name}` })
    } catch (e) {
      setStatus({ ok: false, text: e instanceof Error ? e.message : String(e) })
    } finally {
      setTesting(false)
    }
  }

  return (
    <Card
      icon={Sparkles}
      title="Yapay zekâ ile oku/yaz"
      subtitle="İsteğe bağlı · kapalıyken demo tamamen kural tabanlı çalışır"
      action={settings.aiEnabled && hasKey ? <Badge tone="success" dot>Açık</Badge> : <Badge tone="neutral">Kapalı</Badge>}
    >
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900">
        <p className="flex items-center gap-1.5 font-semibold"><TriangleAlert className="h-4 w-4" aria-hidden /> Yalnız demo içindir</p>
        <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
          <li>API anahtarınız koda gömülü değildir; yalnız <strong>bu tarayıcının yerel deposunda</strong> saklanır ve sunucumuz yoktur.</li>
          <li>İstekler tarayıcıdan doğrudan Anthropic API’sine gider; müşteri adı, fatura numarası ve tutar gibi (örnek) bilgiler gönderilir.</li>
          <li>Gerçek kullanımda anahtar tarayıcıda tutulmaz, istekler şirket sunucusu üzerinden yapılır. Paylaşılan bilgisayarda anahtar girmeyin.</li>
        </ul>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <span className="mb-1 block text-xs font-medium text-slate-500">Anthropic API anahtarı</span>
          {hasKey ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-9 items-center gap-2 rounded-lg bg-slate-50 px-3 font-mono text-sm text-slate-700 ring-1 ring-slate-200">
                <KeyRound className="h-4 w-4 text-slate-400" aria-hidden />
                {maskKey(settings.apiKey)}
              </span>
              <Button variant="secondary" icon={PlugZap} onClick={test} disabled={testing}>
                {testing ? 'Deneniyor…' : 'Bağlantıyı test et'}
              </Button>
              <Button variant="danger" icon={Trash2} onClick={removeKey}>Anahtarı sil</Button>
            </div>
          ) : (
            <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); saveKey() }}>
              <div className="relative min-w-0 flex-1">
                <input
                  type={show ? 'text' : 'password'} value={key} onChange={(e) => setKey(e.target.value)}
                  placeholder="sk-ant-…" autoComplete="off" spellCheck={false} className={`${inputCls} pr-9 font-mono`} aria-label="API anahtarı"
                />
                <button type="button" onClick={() => setShow((v) => !v)} className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-slate-400 hover:text-slate-600" aria-label={show ? 'Anahtarı gizle' : 'Anahtarı göster'}>
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <Button type="submit" variant="primary" icon={KeyRound} disabled={!key.trim()}>Bu tarayıcıya kaydet</Button>
            </form>
          )}
          {status && (
            <p className={`mt-2 flex items-center gap-1.5 text-xs ${status.ok ? 'text-emerald-700' : 'text-rose-600'}`}>
              {status.ok ? <ShieldCheck className="h-3.5 w-3.5" /> : <TriangleAlert className="h-3.5 w-3.5" />} {status.text}
            </p>
          )}
          {testing && <Loader2 className="mt-2 h-4 w-4 animate-spin text-slate-400" aria-label="Deneniyor" />}
        </div>

        <Field label="Model" hint="Varsayılan Claude Opus 5.5. Opus ve Sonnet, bir isteği yanıtlamazsa Anthropic yedek modele yönlendirir.">
          <select value={model} onChange={(e) => updateSettings({ aiModel: e.target.value })} className={inputCls}>
            {AI_MODELS.map((m) => <option key={m.id} value={m.id}>{m.label} — {m.hint}</option>)}
          </select>
        </Field>
        <div className="flex items-end">
          <Toggle
            checked={settings.aiEnabled && hasKey} onChange={toggle} disabled={!hasKey}
            label="Yapay zekâ ile oku/yaz" hint={hasKey ? 'Taslak yazma ve cevap okumada Claude kullanılır' : 'Önce bir API anahtarı girin'}
          />
        </div>
      </div>

      <div className="mt-4 grid gap-2 border-t border-slate-100 pt-4 text-xs text-slate-600 sm:grid-cols-3">
        <Guarantee icon={ShieldCheck} title="İnsan onayı değişmez">Yapay zekâ taslağı da onay kuyruğunda bekler; onaysız hiçbir şey gitmez.</Guarantee>
        <Guarantee icon={Scale} title="Otomatik kontrol">Fatura no, tutar ve imza kayıtlarla karşılaştırılır; tehdit dili engellenir.</Guarantee>
        <Guarantee icon={Bot} title="Kural tabanlı yedek">Hata ya da bağlantı sorunu olursa kural tabanlı sonuç geçerli kalır.</Guarantee>
      </div>
    </Card>
  )
}

function Guarantee({ icon: Icon, title, children }: { icon: typeof Bot; title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg bg-slate-50 p-3">
      <p className="flex items-center gap-1.5 font-semibold text-slate-800"><Icon className="h-3.5 w-3.5 text-brand-600" aria-hidden /> {title}</p>
      <p className="mt-1 leading-relaxed">{children}</p>
    </div>
  )
}

// ───────────────────────── Kullanım rehberi ─────────────────────────

function GuideCard() {
  const navigate = useNavigate()
  const hidden = useOnboarding((s) => s.checklistHidden)
  const { startTour, showChecklist } = useOnboarding.getState()
  return (
    <Card icon={GraduationCap} title="Kullanım rehberi" subtitle="Ekranları tanıtan tur, ilk adımlar listesi ve sunum senaryosu">
      <div className="space-y-2">
        <Button variant="secondary" icon={PlayCircle} className="w-full" onClick={() => { navigate('/'); startTour() }}>Turu yeniden başlat</Button>
        <Button variant="subtle" icon={MonitorPlay} className="w-full" onClick={() => usePresentation.getState().open()}>Sunum modunu başlat</Button>
        <Button
          variant="ghost" icon={ListChecks} className="w-full"
          onClick={() => { showChecklist(); navigate('/'); toast('İlk adımlar listesi genel bakışa eklendi', 'Liste bu andan sonraki işlemlerinizi sayar.', 'bilgi') }}
        >
          {hidden ? 'İlk adımlar listesini geri getir' : 'İlk adımlar listesini sıfırla'}
        </Button>
      </div>
    </Card>
  )
}

// ───────────────────────── Kullanıcı ─────────────────────────

function UserCard() {
  const team = useStore((s) => s.team)
  const current = useStore((s) => s.settings.currentUserId)
  const updateSettings = useStore((s) => s.updateSettings)
  return (
    <Card icon={UserRound} title="Demo kullanıcısı" subtitle="Onaylar ve denetim kaydı bu kişi adına yazılır">
      <div className="space-y-1.5">
        {team.map((m) => (
          <button
            key={m.id} type="button"
            onClick={() => { if (m.id !== current) { updateSettings({ currentUserId: m.id }); toast(`${m.name} olarak devam ediyorsunuz`, undefined, 'bilgi') } }}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition ${m.id === current ? 'bg-brand-50 ring-1 ring-brand-200' : 'hover:bg-slate-50'}`}
            aria-pressed={m.id === current}
          >
            <Avatar name={m.name} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-slate-800">{m.name}</span>
              <span className="block truncate text-xs text-slate-500">{ROLE_LABEL[m.role]}</span>
            </span>
            {m.id === current && <Badge tone="brand">Siz</Badge>}
          </button>
        ))}
      </div>
    </Card>
  )
}

// ───────────────────────── Uyum ─────────────────────────

function ComplianceCard() {
  const rules = [
    ['Mesai ve hafta sonu', 'Gönderim penceresi dışında onaylanan mesaj bir sonraki uygun saate planlanır.'],
    ['Sıklık sınırı', 'Haftalık mesaj sayısı ve iki mesaj arası süre aşılırsa gönderim bekletilir.'],
    ['İtiraz ve söz', 'Açık itirazı ya da bekleyen ödeme sözü olan faturaya hatırlatma gitmez.'],
    ['Dil kontrolü', 'İcra, haciz, mahkeme, kara liste, teşhir gibi baskı ifadeleri onayı engeller.'],
    ['Pazarlama yok', 'Mesajlar yalnız mevcut borca dair bilgilendirmedir; kampanya içeriği eklenmez.'],
    ['Kişisel veriler', 'İletişim bilgileri yalnız tahsilat amacıyla ve müşterinin tercih ettiği kanaldan kullanılır.'],
    ['İz kaydı', 'Her onay, ret, düzenleme ve ayar değişikliği denetim kaydına yazılır.'],
  ]
  return (
    <Card icon={ShieldCheck} title="Uyum ilkeleri" subtitle="Ajanın her mesajda uyguladığı kontroller">
      <ul className="space-y-2.5">
        {rules.map(([t, d]) => (
          <li key={t} className="flex gap-2.5 text-xs">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden />
            <span><span className="font-semibold text-slate-800">{t}.</span> <span className="text-slate-600">{d}</span></span>
          </li>
        ))}
      </ul>
      <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
        Bu liste ürün tasarımını anlatır, hukuki görüş değildir. KVKK ve ticari ileti mevzuatı açısından gerçek kullanımdan önce hukuk danışmanınızla birlikte değerlendirilmelidir.
      </p>
    </Card>
  )
}

// ───────────────────────── Veri ─────────────────────────

function DataCard() {
  const resetDemo = useStore((s) => s.resetDemo)
  const [confirm, setConfirm] = useState(false)

  const exportJSON = () => {
    const s = useStore.getState()
    const data = {
      not: 'Arly demo verisi · tüm veriler örnek veridir',
      disaAktarim: new Date().toISOString(),
      settings: { ...s.settings, apiKey: undefined },
      customers: s.customers, invoices: s.invoices, drafts: s.drafts, messages: s.messages, replies: s.replies,
      promises: s.promises, disputes: s.disputes, cheques: s.cheques, bankTransactions: s.bankTransactions,
      tasks: s.tasks, callLogs: s.callLogs, flows: s.flows, templates: s.templates, audit: s.audit,
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = Object.assign(document.createElement('a'), { href: url, download: `arly-demo-${new Date().toISOString().slice(0, 10)}.json` })
    a.click()
    URL.revokeObjectURL(url)
    toast('Veri dışa aktarıldı', 'API anahtarı dosyaya eklenmedi.', 'bilgi')
  }

  return (
    <Card icon={Database} title="Demo verisi" subtitle="Tüm veriler örnek veridir ve yalnız bu tarayıcıda durur">
      <div className="space-y-2">
        <Button variant="secondary" icon={Download} onClick={exportJSON} className="w-full">Veriyi JSON olarak indir</Button>
        <Button variant="danger" icon={RotateCcw} onClick={() => setConfirm(true)} className="w-full">Örnek veriyi sıfırla</Button>
      </div>
      <Modal
        open={confirm} onClose={() => setConfirm(false)} size="sm"
        title="Örnek veri sıfırlansın mı?"
        description="Onaylar, eşleştirmeler, içe aktarılan kayıtlar ve notlar silinir; demo başlangıç durumuna döner. Yapay zekâ ayarlarınız korunur."
        footer={<>
          <Button variant="ghost" onClick={() => setConfirm(false)}>Vazgeç</Button>
          <Button variant="danger" icon={RotateCcw} onClick={() => { resetDemo(); setConfirm(false) }}>Sıfırla</Button>
        </>}
      >
        <p className="text-sm text-slate-600">Bu işlem geri alınamaz. İsterseniz önce veriyi JSON olarak indirebilirsiniz.</p>
      </Modal>
    </Card>
  )
}

// ───────────────────────── Yardımcılar ─────────────────────────

function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <label className={`flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2 ${disabled ? 'opacity-60' : 'cursor-pointer hover:bg-slate-50'}`}>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-slate-800">{label}</span>
        {hint && <span className="block text-[11px] text-slate-500">{hint}</span>}
      </span>
      <span className="relative inline-flex shrink-0">
        <input type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-6 w-11 rounded-full bg-slate-300 transition peer-checked:bg-brand-600 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-300" />
        <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition peer-checked:translate-x-5" />
      </span>
    </label>
  )
}

const clamp = (n: number, lo: number, hi: number) => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : lo)
const maskKey = (k: string) => (k.length > 14 ? `${k.slice(0, 7)}…${k.slice(-4)}` : '••••••••')
