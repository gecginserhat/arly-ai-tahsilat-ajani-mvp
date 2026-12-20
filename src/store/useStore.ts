/**
 * Uygulama durumu (Zustand). Veriler tarayıcının localStorage'ında saklanır.
 * Her kullanıcı işlemi denetim kaydına yazılır. Mesaj gönderimi ve banka bağlantıları simülasyondur.
 */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { DATA_VERSION, generateDemoData, type DemoData } from '../data/seed'
import { allocatePayment, suggestMatches } from '../engine/bankMatch'
import { CHEQUE_STATUS_LABEL } from '../engine/cheques'
import { nextSendSlot } from '../engine/compliance'
import { diffDays, toISODate } from '../engine/dates'
import { formatDateTR, formatTLPlain, normalizeTR } from '../engine/text'

import { evaluatePromise, paidSincePromise } from '../engine/promises'
import { describeOutcome, promiseDiffText, promisesSettledBy, type MatchOutcome } from '../engine/reconcile'
import { DEFAULT_TEMPLATES, generateMessage } from '../engine/templates'
import { DEFAULT_FLOWS } from '../engine/dunning'
import { classifyReply, REPLY_LABEL } from '../engine/replyParser'
import { openAmount, round2 } from '../engine/invoices'
import type {
  ReplyClassification,
  CallOutcome,
  ChequeStatus,
  Channel,
  Dispute,
  DisputeReason,
  Draft,
  DunningStep,
  MessageTemplate,
  Segment,
  PaymentPromise,
  ReplyLabel,
  Settings,
  Task,
  Tone,
  ContactChannel,
} from '../types'
import { toast } from './toast'
import { demoNow, demoToday } from '../lib/demoClock'

export const AGENT_ID = 'agent'

const nowISO = () => {
  const d = demoNow()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${toISODate(d)}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}
const today = () => demoToday()
let counter = Date.now() % 100000
const newId = (prefix: string) => `${prefix}-${(counter++).toString(36)}`

export interface StoreActions {
  resetDemo: () => void
  runDailyAutomation: () => void
  // Onay kuyruğu
  updateDraft: (id: string, patch: Partial<Pick<Draft, 'body' | 'subject' | 'channel' | 'tone'>>) => void
  regenerateDraft: (id: string, tone: Tone, channel: Channel) => void
  approveDraft: (id: string, notBefore?: Date) => void
  addDraft: (d: Omit<Draft, 'id' | 'createdAt' | 'status'>) => void
  rejectDraft: (id: string, reason: string) => void
  applyAiDraft: (id: string, d: { subject?: string; body: string; notes: string[] }) => void
  // Gelen cevaplar
  reclassifyReply: (id: string, label: ReplyLabel) => void
  resolveReply: (id: string, action: string) => void
  setReplyClassification: (id: string, agent: ReplyClassification) => void
  // Ödeme sözleri, itirazlar
  createPromise: (p: Omit<PaymentPromise, 'id' | 'createdAt' | 'status' | 'createdBy'>) => string
  setPromiseStatus: (id: string, status: PaymentPromise['status']) => void
  createDispute: (d: { customerId: string; invoiceId: string; reason: DisputeReason; amount: number; description: string; ownerId: string }) => void
  updateDispute: (id: string, patch: Partial<Dispute>) => void
  // Arama
  logCall: (c: { customerId: string; outcome: CallOutcome; note: string; promise?: { date: string; amount: number; invoiceIds: string[] } }) => void
  // Banka
  /** Eşleşmeyi işler; müşterinin sözünü kapatır, taslaklarını geri çeker. Ajanın yaptıklarını döner. */
  matchBankTx: (txId: string, invoiceIds: string[], opts?: { silent?: boolean }) => MatchOutcome | undefined
  ignoreBankTx: (txId: string) => void
  // Çek ve senet
  updateChequeStatus: (id: string, status: ChequeStatus, note?: string) => void
  // İçe aktarma
  importInvoices: (rows: ImportedInvoice[], source: string) => { invoices: number; customers: number; skipped: number }
  importBankTransactions: (rows: ImportedBankTx[], source: string) => number
  // Hatırlatma akışları ve şablonlar
  updateFlowStep: (segment: Segment, stepId: string, patch: Partial<DunningStep>) => void
  addFlowStep: (segment: Segment) => void
  removeFlowStep: (segment: Segment, stepId: string) => void
  updateTemplate: (id: string, patch: Partial<Pick<MessageTemplate, 'name' | 'subject' | 'body' | 'tone'>>) => void
  resetFlowsAndTemplates: () => void
  // Müşteri
  reassignCustomer: (customerId: string, memberId: string) => void
  updateCustomerNotes: (customerId: string, notes: string) => void
  // Görevler ve ayarlar
  addTask: (t: Omit<Task, 'id' | 'createdAt' | 'status'>) => void
  toggleTask: (id: string) => void
  updateSettings: (patch: Partial<Settings>) => void
  log: (action: string, entity: string, detail: string, entityId?: string, actorId?: string) => void
  // Sunum modu: dış dünyadan gelen olayların simülasyonu (gerçek bağlantı yok)
  /** Müşteriden yeni cevap gelmiş gibi ekler; cevap kural motoruyla okunur. Cevap kimliğini döner. */
  simulateIncomingReply: (r: { customerId: string; body: string; channel: Channel; invoiceIds: string[] }) => string
  /** Bankaya havale düşmüş gibi eşleşmemiş hareket ekler. Hareket kimliğini döner. */
  simulateBankTransaction: (t: { amount: number; description: string; senderName: string }) => string
}

export interface ImportedInvoice { cariKod: string; unvan: string; faturaNo: string; faturaTarihi: string; vade: string; tutar: number; aciklama?: string }
export interface ImportedBankTx { tarih: string; tutar: number; aciklama: string; gonderen?: string }

export type AppState = DemoData & StoreActions

const CHANNEL_LABEL: Record<ContactChannel, string> = { whatsapp: 'WhatsApp', email: 'E-posta', sms: 'SMS', phone: 'Telefon' }

export const useStore = create<AppState>()(
  persist(
    (set, get) => {
      const me = () => get().settings.currentUserId
      const customerName = (id: string) => get().customers.find((c) => c.id === id)?.shortName ?? ''

      return {
        ...generateDemoData(),

        log: (action, entity, detail, entityId, actorId) =>
          set((s) => {
            const actor = actorId ?? s.settings.currentUserId
            const last = s.audit[0]
            // Aynı kişinin aynı kayıttaki ardışık düzenlemeleri (ör. şablona yazı yazmak) 2 dakika içinde tek kayıtta birleşir
            if (last && last.action === action && (entityId ? last.entityId === entityId : last.detail === detail) && last.actorId === actor && demoNow().getTime() - new Date(last.at).getTime() < 120_000 && /güncellendi|değişti/.test(action))
              return { audit: [{ ...last, at: nowISO() }, ...s.audit.slice(1)] }
            return { audit: [{ id: newId('log'), at: nowISO(), actorId: actor, action, entity, entityId, detail }, ...s.audit] }
          }),

        resetDemo: () => {
          // Yapay zekâ ayarları (anahtar dahil) sıfırlamada korunur; anahtar Ayarlar'dan ayrıca silinebilir
          const { apiKey, aiEnabled, aiModel } = get().settings
          const fresh = generateDemoData()
          set({ ...fresh, settings: { ...fresh.settings, apiKey, aiEnabled, aiModel } })
          get().runDailyAutomation()
          toast('Örnek veri sıfırlandı', 'Tüm ekranlar başlangıç durumuna döndü.')
        },

        /** Açılışta çalışır: bekleyen sözleri değerlendirir, bozulanlar için takip görevi açar */
        runDailyAutomation: () => {
          const s = get()
          const t = today()
          let broken = 0
          const tasks: Task[] = []
          const promises = s.promises.map((p) => {
            const status = evaluatePromise(p, s.invoices, t)
            if (status === p.status) return p
            if (status === 'bozuldu') {
              broken++
              const c = s.customers.find((x) => x.id === p.customerId)!
              const taskId = newId('gorev')
              tasks.push({
                id: taskId, type: 'takip', customerId: c.id, title: `Bozulan söz: ${c.shortName} — yeniden ara, yeni tarih al`,
                dueDate: t, assigneeId: c.assignedTo, status: 'acik', createdAt: nowISO(), source: 'Bozulan ödeme sözü (otomatik)',
              })
              get().log('Ödeme sözü bozuldu olarak işaretlendi', 'Ödeme sözü', `${c.shortName} · takip görevi açıldı`, p.id, AGENT_ID)
              return { ...p, status, followUpTaskId: taskId }
            }
            get().log('Ödeme sözü tutuldu olarak işaretlendi', 'Ödeme sözü', s.customers.find((x) => x.id === p.customerId)?.shortName ?? '', p.id, AGENT_ID)
            return { ...p, status }
          })
          if (promises.some((p, i) => p !== s.promises[i])) set({ promises, tasks: [...tasks, ...get().tasks] })
          if (broken) toast(`${broken} ödeme sözü bozuldu`, `Ajan ${broken === 1 ? 'bunun için bir' : 'her biri için'} takip görevi açtı.`, 'uyari')
        },

        updateDraft: (id, patch) =>
          set((s) => ({ drafts: s.drafts.map((d) => (d.id === id ? { ...d, ...patch, edited: true } : d)) })),

        regenerateDraft: (id, tone, channel) => {
          const s = get()
          const d = s.drafts.find((x) => x.id === id)
          if (!d) return
          const customer = s.customers.find((c) => c.id === d.customerId)!
          const invoices = s.invoices.filter((i) => d.invoiceIds.includes(i.id))
          // İleri tarihe planlı taslak, gönderileceği güne göre yazılır
          const asOf = d.scheduledFor && d.scheduledFor.slice(0, 10) > today() ? d.scheduledFor.slice(0, 10) : today()
          const gen = generateMessage({ customer, invoices, today: asOf, sender: s.settings.senderSignature }, tone, channel, s.templates)
          set({ drafts: s.drafts.map((x) => (x.id === id ? { ...x, tone, channel, body: gen.body, subject: gen.subject, edited: false, aiGenerated: false, aiNotes: undefined } : x)) })
        },

        applyAiDraft: (id, d) => {
          const draft = get().drafts.find((x) => x.id === id)
          if (!draft) return
          set((s) => ({ drafts: s.drafts.map((x) => (x.id === id ? { ...x, body: d.body, subject: d.subject, edited: false, aiGenerated: true, aiNotes: d.notes.length ? d.notes : undefined } : x)) }))
          get().log('Taslak yapay zekâ ile yazıldı', 'Taslak', `${customerName(draft.customerId)}${d.notes.length ? ` · ${d.notes.length} kontrol uyarısı` : ''}`, id, AGENT_ID)
        },

        approveDraft: (id, notBefore) => {
          const s = get()
          const d = s.drafts.find((x) => x.id === id)
          if (!d) return
          const now = demoNow()
          const slot = nextSendSlot(now, s.settings)
          const candidates = [d.scheduledFor && new Date(d.scheduledFor) > now ? new Date(d.scheduledFor) : undefined, slot, notBefore && notBefore > now ? notBefore : undefined]
          const scheduled = candidates.filter((x): x is Date => !!x).sort((a, b) => b.getTime() - a.getTime())[0]
          const status: Draft['status'] = scheduled ? 'planlandi' : 'onaylandi'
          // Başka bir güne planlandıysa "vadesi bugün", "N gündür açık" gibi ifadeler o güne göre yeniden yazılır.
          // Elle düzenlenmiş ya da yapay zekâ ile yazılmış metne dokunulmaz; kullanıcı uyarılır.
          const sendDay = scheduled ? toISODate(scheduled) : today()
          const dayShift = sendDay !== today()
          let text = { body: d.body, subject: d.subject }
          if (dayShift && !d.edited && !d.aiGenerated) {
            const customer = s.customers.find((c) => c.id === d.customerId)!
            const invoices = s.invoices.filter((i) => d.invoiceIds.includes(i.id))
            const gen = generateMessage({ customer, invoices, today: sendDay, sender: s.settings.senderSignature }, d.tone, d.channel, s.templates)
            text = { body: gen.body, subject: gen.subject }
          }
          set({
            drafts: s.drafts.map((x) =>
              x.id === id ? { ...x, ...text, status, decidedBy: me(), decidedAt: nowISO(), scheduledFor: scheduled ? toLocalISO(scheduled) : undefined } : x,
            ),
            messages: scheduled
              ? s.messages
              : [...s.messages, { id: newId('msj'), customerId: d.customerId, invoiceIds: d.invoiceIds, direction: 'giden', channel: d.channel, at: nowISO(), body: d.body, subject: d.subject, authorId: me() }],
          })
          get().log(
            scheduled ? 'Taslak onaylandı ve planlandı' : 'Taslak onaylandı ve gönderildi',
            'Mesaj',
            `${customerName(d.customerId)} · ${CHANNEL_LABEL[d.channel]}${d.edited ? ' · düzenlenmiş metin' : ''}`,
            id,
          )
          toast(
            scheduled ? 'Mesaj planlandı' : 'Mesaj gönderildi (simülasyon)',
            scheduled
              ? `${customerName(d.customerId)} · ${scheduled.toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' })}${
                  dayShift ? (d.edited || d.aiGenerated ? '. Düzenlenmiş metindeki tarih ifadelerini gönderim gününe göre kontrol edin.' : '. Metindeki tarih ifadeleri gönderim gününe göre güncellendi.') : ''
                }`
              : `${customerName(d.customerId)} · ${CHANNEL_LABEL[d.channel]}`,
          )
        },

        addDraft: (d) => {
          const id = newId('tsl')
          set((s) => ({ drafts: [{ ...d, id, createdAt: nowISO(), status: 'bekliyor' }, ...s.drafts] }))
          get().log('Taslak hazırlandı', 'Mesaj', `${customerName(d.customerId)} · ${d.reason}`, id, AGENT_ID)
        },

        rejectDraft: (id, reason) => {
          const d = get().drafts.find((x) => x.id === id)
          if (!d) return
          set((s) => ({ drafts: s.drafts.map((x) => (x.id === id ? { ...x, status: 'reddedildi', rejectReason: reason, decidedBy: me(), decidedAt: nowISO() } : x)) }))
          get().log('Taslak reddedildi', 'Mesaj', `${customerName(d.customerId)} · ${reason || 'gerekçe belirtilmedi'}`, id)
          toast('Taslak reddedildi', 'Ajan bu müşteri için akışın bir sonraki adımını bekleyecek.', 'bilgi')
        },

        setReplyClassification: (id, agent) => {
          const r = get().replies.find((x) => x.id === id)
          if (!r) return
          set((s) => ({ replies: s.replies.map((x) => (x.id === id ? { ...x, agent } : x)) }))
          get().log('Cevap yapay zekâ ile okundu', 'Gelen cevap', `${customerName(r.customerId)} · ${REPLY_LABEL[agent.label]} (%${Math.round(agent.confidence * 100)})`, id, AGENT_ID)
        },

        reclassifyReply: (id, label) => {
          const r = get().replies.find((x) => x.id === id)
          if (!r) return
          set((s) => ({ replies: s.replies.map((x) => (x.id === id ? { ...x, userLabel: label === x.agent.label ? undefined : label } : x)) }))
          get().log('Sınıflandırma düzeltildi', 'Gelen cevap', `${customerName(r.customerId)} · ${REPLY_LABEL[r.userLabel ?? r.agent.label]} → ${REPLY_LABEL[label]}`, id)
          toast('Sınıflandırma güncellendi', 'Düzeltmeniz kural setini iyileştirmek için kaydedildi.', 'bilgi')
        },

        resolveReply: (id, action) => {
          const r = get().replies.find((x) => x.id === id)
          if (!r) return
          set((s) => ({ replies: s.replies.map((x) => (x.id === id ? { ...x, handled: true, handledAction: action } : x)) }))
          get().log('Cevap işlendi', 'Gelen cevap', `${customerName(r.customerId)} · ${action}`, id)
        },

        createPromise: (p) => {
          const id = newId('soz')
          set((s) => ({ promises: [{ ...p, id, createdAt: nowISO(), status: 'bekliyor', createdBy: me() }, ...s.promises] }))
          get().log('Ödeme sözü kaydedildi', 'Ödeme sözü', `${customerName(p.customerId)} · ${p.promisedDate}`, id)
          return id
        },

        setPromiseStatus: (id, status) => {
          const p = get().promises.find((x) => x.id === id)
          if (!p) return
          let followUpTaskId = p.followUpTaskId
          if (status === 'bozuldu' && !followUpTaskId) {
            const c = get().customers.find((x) => x.id === p.customerId)!
            followUpTaskId = newId('gorev')
            get().addTask({ type: 'takip', customerId: c.id, title: `Bozulan söz: ${c.shortName} — yeniden ara, yeni tarih al`, dueDate: today(), assigneeId: c.assignedTo, source: 'Bozulan ödeme sözü' })
          }
          set((s) => ({ promises: s.promises.map((x) => (x.id === id ? { ...x, status, followUpTaskId } : x)) }))
          get().log('Ödeme sözü durumu değişti', 'Ödeme sözü', `${customerName(p.customerId)} · ${status}`, id)
        },

        createDispute: (d) => {
          const id = newId('itr')
          set((s) => ({ disputes: [{ ...d, id, status: 'acik', openedAt: today() }, ...s.disputes] }))
          get().addTask({ type: 'itiraz', customerId: d.customerId, title: `İtiraz incele: ${customerName(d.customerId)}`, dueDate: today(), assigneeId: d.ownerId, source: 'İtiraz kaydı' })
          get().log('İtiraz kaydı açıldı', 'İtiraz', `${customerName(d.customerId)} · ${d.reason}`, id)
        },

        updateDispute: (id, patch) => {
          const d = get().disputes.find((x) => x.id === id)
          if (!d) return
          set((s) => ({ disputes: s.disputes.map((x) => (x.id === id ? { ...x, ...patch, resolvedAt: patch.status === 'cozuldu' ? today() : x.resolvedAt } : x)) }))
          get().log('İtiraz güncellendi', 'İtiraz', `${customerName(d.customerId)} · ${patch.status ?? 'düzenlendi'}`, id)
        },

        logCall: ({ customerId, outcome, note, promise }) => {
          set((s) => ({
            callLogs: [{ id: newId('arm'), customerId, at: nowISO(), byId: me(), outcome, note }, ...s.callLogs],
            messages: [...s.messages, { id: newId('msj'), customerId, invoiceIds: promise?.invoiceIds ?? [], direction: 'giden', channel: 'phone', at: nowISO(), body: `Telefon görüşmesi: ${note || outcome}`, authorId: me() }],
          }))
          if (promise) get().createPromise({ customerId, invoiceIds: promise.invoiceIds, promisedDate: promise.date, amount: promise.amount, source: 'phone', note })
          get().log('Arama kaydedildi', 'Arama', `${customerName(customerId)} · ${outcome}`)
        },

        matchBankTx: (txId, invoiceIds, opts) => {
          const s = get()
          const tx = s.bankTransactions.find((t) => t.id === txId)
          if (!tx) return
          const allocation = allocatePayment(tx.amount, s.invoices.filter((i) => invoiceIds.includes(i.id)))
          // Ajanın ilk önerisiyle aynı faturalar mı seçildi? (Katkı panelindeki "öneriyle eşleşen" oranı için)
          const top = suggestMatches(tx, s.invoices, s.customers)[0]
          const matchedVia: 'oneri' | 'elle' = top && top.invoiceIds.length === invoiceIds.length && top.invoiceIds.every((id) => invoiceIds.includes(id)) ? 'oneri' : 'elle'
          set({
            bankTransactions: s.bankTransactions.map((t) => (t.id === txId ? { ...t, status: 'eslesti', matchedInvoiceIds: invoiceIds, matchedVia } : t)),
            invoices: s.invoices.map((inv) => {
              const a = allocation.find((x) => x.invoiceId === inv.id)
              return a ? { ...inv, payments: [...inv.payments, { id: newId('pay'), date: tx.date, amount: round2(a.amount), method: 'havale', bankTxId: tx.id }] } : inv
            }),
          })
          get().log('Banka hareketi eşleştirildi', 'Banka', `${tx.senderName} → ${invoiceIds.length} fatura`, txId)

          // Ajanın takip işleri: bekleyen sözü kapat, onay kuyruğundaki taslakları geri çek
          const after = get()
          const customerId = after.invoices.find((i) => invoiceIds.includes(i.id))?.customerId
          const outcome: MatchOutcome | undefined = customerId ? { customerName: customerName(customerId), kept: [], withdrawn: 0 } : undefined
          if (customerId && outcome) {
            const t = today()
            const pending = after.promises.filter((p) => p.customerId === customerId && p.status === 'bekliyor')
            const settle = new Set(promisesSettledBy(pending, invoiceIds).map((p) => p.id))
            const promises = after.promises.map((p) => {
              if (!settle.has(p.id)) return p
              const paid = paidSincePromise(p, after.invoices, t) || round2(tx.amount)
              const kept = { promisedDate: p.promisedDate, promised: p.amount, paid }
              outcome.kept.push(kept)
              const diff = promiseDiffText(kept)
              get().log('Ödeme sözü tutuldu olarak işaretlendi', 'Ödeme sözü', `${outcome.customerName} · ${formatDateTR(p.promisedDate)} sözü · banka eşleşmesi${diff ? ` · ${diff}` : ''}`, p.id, AGENT_ID)
              return { ...p, status: 'tutuldu' as const, note: [p.note, `Banka eşleşmesiyle kapatıldı (${formatDateTR(tx.date)}, ${formatTLPlain(paid)})${diff ? `: ${diff}` : ''}`].filter(Boolean).join(' · ') }
            })
            const reason = `Ödeme geldi: ${tx.senderName} · ${formatTLPlain(tx.amount)} (${formatDateTR(tx.date)})`
            const drafts = after.drafts.map((d) => {
              if (d.customerId !== customerId || d.status !== 'bekliyor') return d
              outcome.withdrawn++
              return { ...d, status: 'geri_cekildi' as const, decidedBy: AGENT_ID, decidedAt: nowISO(), withdrawnReason: reason }
            })
            set({ promises, drafts })
            if (outcome.withdrawn) get().log('Taslak geri çekildi', 'Taslak', `${outcome.customerName} · ${outcome.withdrawn} taslak · ${reason}`, txId, AGENT_ID)
          }

          get().runDailyAutomation()
          if (!opts?.silent) {
            const agent = outcome ? describeOutcome(outcome) : ''
            toast('Tahsilat işlendi', `${allocation.length} faturaya dağıtıldı.${agent ? ` Ajan: ${agent}` : ''}`)
          }
          return outcome
        },

        ignoreBankTx: (txId) => {
          set((s) => ({ bankTransactions: s.bankTransactions.map((t) => (t.id === txId ? { ...t, status: 'yok_sayildi' } : t)) }))
          get().log('Banka hareketi yok sayıldı', 'Banka', txId, txId)
        },

        /**
         * Evrak alındığında fatura ödenmiş sayılır (ödeme yöntemi çek/senet).
         * Karşılıksız/protesto olursa o ödeme geri alınır ve fatura yeniden açılır; sonradan tahsil edilirse bugün tarihli ödeme eklenir.
         */
        updateChequeStatus: (id, status, note) => {
          const s = get()
          const ch = s.cheques.find((c) => c.id === id)
          if (!ch || ch.status === status) return
          const wasProblem = ch.status === 'karsiliksiz' || ch.status === 'protestolu'
          let invoices = s.invoices
          if (status === 'karsiliksiz' && !wasProblem) {
            invoices = invoices.map((inv) => {
              if (!ch.invoiceIds.includes(inv.id)) return inv
              const idx = inv.payments.findIndex((p) => p.method === ch.kind && p.date === ch.issueDate && Math.abs(p.amount - ch.amount) < 0.01)
              return idx === -1 ? inv : { ...inv, payments: inv.payments.filter((_, i) => i !== idx) }
            })
            const c = s.customers.find((x) => x.id === ch.customerId)!
            get().addTask({ type: 'cek_senet', customerId: c.id, title: `Karşılıksız ${ch.kind === 'cek' ? 'çek' : 'senet'}: ${c.shortName} — müşteriyle görüş, hukuki süreci değerlendir`, dueDate: today(), assigneeId: c.assignedTo, source: 'Çek/senet durumu' })
          }
          if (status === 'tahsil_edildi' && wasProblem) {
            const allocation = allocatePayment(ch.amount, invoices.filter((i) => ch.invoiceIds.includes(i.id)))
            invoices = invoices.map((inv) => {
              const a = allocation.find((x) => x.invoiceId === inv.id)
              return a ? { ...inv, payments: [...inv.payments, { id: newId('pay'), date: today(), amount: round2(a.amount), method: ch.kind }] } : inv
            })
          }
          set({ invoices, cheques: get().cheques.map((c) => (c.id === id ? { ...c, status, note: note || c.note } : c)) })
          get().log('Çek/senet durumu değişti', ch.kind === 'cek' ? 'Çek' : 'Senet', `${customerName(ch.customerId)} · No ${ch.no} · ${CHEQUE_STATUS_LABEL[ch.status]} → ${CHEQUE_STATUS_LABEL[status]}`, id)
          if (status === 'karsiliksiz') toast('Evrak karşılıksız olarak işaretlendi', 'İlgili fatura yeniden açıldı ve takip görevi oluşturuldu.', 'uyari')
          else toast('Durum güncellendi', `${CHEQUE_STATUS_LABEL[ch.status]} → ${CHEQUE_STATUS_LABEL[status]}`)
        },

        /** ERP dosyasından gelen faturaları ekler; bilinmeyen cari kodlar için yeni müşteri kartı açar */
        importInvoices: (rows, source) => {
          const s = get()
          const customers = [...s.customers]
          const existingNos = new Set(s.invoices.map((i) => i.no))
          const fresh: typeof s.invoices = []
          let newCustomers = 0
          let skipped = 0
          for (const r of rows) {
            if (existingNos.has(r.faturaNo)) {
              skipped++
              continue
            }
            let c = customers.find((x) => x.code === r.cariKod) ?? customers.find((x) => normalizeTR(x.name) === normalizeTR(r.unvan))
            if (!c) {
              const words = r.unvan.split(/\s+/)
              c = {
                id: newId('mus'), code: r.cariKod, name: r.unvan, shortName: words.slice(0, 2).join(' '), sector: 'İçe aktarıldı', city: '—', taxNo: '—',
                contactName: 'Yetkili (bilinmiyor)', contactTitle: '—', phone: '—', email: '—', preferredChannel: 'email', creditLimit: 0,
                paymentTermDays: Math.max(0, diffDays(r.faturaTarihi, r.vade)), assignedTo: me(), customerSince: today(), notes: `${source} ile oluşturuldu; iletişim bilgilerini tamamlayın.`,
              }
              customers.push(c)
              newCustomers++
            }
            existingNos.add(r.faturaNo)
            fresh.push({ id: newId('inv'), no: r.faturaNo, customerId: c.id, issueDate: r.faturaTarihi, dueDate: r.vade, amount: r.tutar, description: r.aciklama || 'İçe aktarılan fatura', payments: [] })
          }
          set({ customers, invoices: [...s.invoices, ...fresh] })
          get().log('Veri içe aktarıldı', 'İçe aktarma', `${source}: ${fresh.length} fatura, ${newCustomers} yeni müşteri, ${skipped} atlandı`)
          return { invoices: fresh.length, customers: newCustomers, skipped }
        },

        importBankTransactions: (rows, source) => {
          const txs = rows.map((r) => ({ id: newId('bnk'), date: r.tarih, amount: r.tutar, description: r.aciklama, senderName: r.gonderen || r.aciklama, bank: 'İçe aktarılan ekstre', matchedInvoiceIds: [], status: 'eslesmedi' as const }))
          set((s) => ({ bankTransactions: [...txs, ...s.bankTransactions] }))
          get().log('Veri içe aktarıldı', 'İçe aktarma', `${source}: ${txs.length} banka hareketi`)
          return txs.length
        },

        updateFlowStep: (segment, stepId, patch) => {
          set((s) => ({
            flows: s.flows.map((f) => (f.segment !== segment ? f : { ...f, steps: f.steps.map((st) => (st.id === stepId ? { ...st, ...patch } : st)).sort((a, b) => a.offsetDays - b.offsetDays) })),
          }))
          get().log('Hatırlatma akışı değişti', 'Akış', `${segment} segmenti · ${Object.keys(patch).join(', ')}`)
        },

        addFlowStep: (segment) => {
          set((s) => ({
            flows: s.flows.map((f) => {
              if (f.segment !== segment) return f
              const last = f.steps[f.steps.length - 1]
              const offsetDays = (last?.offsetDays ?? 0) + 7
              const step: DunningStep = { id: newId(segment), offsetDays, action: 'mesaj', channel: 'whatsapp', tone: 'net', templateId: 'tpl-gecikme-net', label: `Vade +${offsetDays} gün: ek hatırlatma` }
              return { ...f, steps: [...f.steps, step] }
            }),
          }))
          get().log('Hatırlatma akışına adım eklendi', 'Akış', `${segment} segmenti`)
        },

        removeFlowStep: (segment, stepId) => {
          set((s) => ({ flows: s.flows.map((f) => (f.segment !== segment ? f : { ...f, steps: f.steps.filter((st) => st.id !== stepId) })) }))
          get().log('Hatırlatma akışından adım silindi', 'Akış', `${segment} segmenti`)
        },

        updateTemplate: (id, patch) => {
          set((s) => ({ templates: s.templates.map((t) => (t.id === id ? { ...t, ...patch } : t)) }))
          get().log('Mesaj şablonu güncellendi', 'Şablon', get().templates.find((t) => t.id === id)?.name ?? id, id)
        },

        resetFlowsAndTemplates: () => {
          set({ flows: DEFAULT_FLOWS, templates: DEFAULT_TEMPLATES })
          get().log('Akışlar ve şablonlar varsayılana döndü', 'Akış', '')
        },

        reassignCustomer: (customerId, memberId) => {
          const prev = get().customers.find((c) => c.id === customerId)
          if (!prev || prev.assignedTo === memberId) return
          set((s) => ({ customers: s.customers.map((c) => (c.id === customerId ? { ...c, assignedTo: memberId } : c)) }))
          const name = (id: string) => get().team.find((t) => t.id === id)?.name ?? id
          get().log('Müşteri sorumlusu değişti', 'Müşteri', `${prev.shortName} · ${name(prev.assignedTo)} → ${name(memberId)}`, customerId)
        },

        updateCustomerNotes: (customerId, notes) => {
          set((s) => ({ customers: s.customers.map((c) => (c.id === customerId ? { ...c, notes: notes || undefined } : c)) }))
          get().log('Müşteri notu güncellendi', 'Müşteri', customerName(customerId), customerId)
        },

        addTask: (t) => set((s) => ({ tasks: [{ ...t, id: newId('gorev'), createdAt: nowISO(), status: 'acik' }, ...s.tasks] })),

        toggleTask: (id) => {
          const t = get().tasks.find((x) => x.id === id)
          if (!t) return
          const status = t.status === 'acik' ? 'tamamlandi' : 'acik'
          set((s) => ({ tasks: s.tasks.map((x) => (x.id === id ? { ...x, status } : x)) }))
          get().log(status === 'tamamlandi' ? 'Görev tamamlandı' : 'Görev yeniden açıldı', 'Görev', t.title, id)
        },

        simulateIncomingReply: ({ customerId, body, channel, invoiceIds }) => {
          const s = get()
          const at = nowISO()
          // Cevap belirli faturalara bağlıysa tutar o faturaların açık tutarıyla karşılaştırılır
          const related = s.invoices.filter((i) => (invoiceIds.length ? invoiceIds.includes(i.id) : i.customerId === customerId))
          const open = round2(related.reduce((sum, i) => sum + openAmount(i), 0))
          const agent = classifyReply(body, { today: today(), openAmount: open })
          const id = newId('cvp')
          set({
            replies: [{ id, customerId, channel, receivedAt: at, body, invoiceIds, agent, handled: false }, ...s.replies],
            messages: [...s.messages, { id: newId('msj'), customerId, invoiceIds, direction: 'gelen', channel, at, body }],
          })
          get().log('Yeni müşteri cevabı alındı (simülasyon)', 'Gelen cevap', `${customerName(customerId)} · ajan okudu: ${REPLY_LABEL[agent.label]}`, id, AGENT_ID)
          return id
        },

        simulateBankTransaction: ({ amount, description, senderName }) => {
          const id = newId('bnk')
          set((s) => ({ bankTransactions: [{ id, date: today(), amount: round2(amount), description, senderName, bank: 'Halkbank', matchedInvoiceIds: [], status: 'eslesmedi' }, ...s.bankTransactions] }))
          get().log('Banka hareketi alındı (simülasyon)', 'Banka', `${senderName} · ${formatTLPlain(amount)}`, id, AGENT_ID)
          return id
        },

        updateSettings: (patch) => {
          set((s) => ({ settings: { ...s.settings, ...patch } }))
          const keys = Object.keys(patch).filter((k) => k !== 'apiKey')
          if (keys.length) get().log('Ayar değiştirildi', 'Ayarlar', keys.join(', '))
        },
      }
    },
    {
      name: 'arly-demo',
      version: DATA_VERSION,
      // Eski sürüm veri yapısı gelirse taze örnek veriyle başla
      migrate: () => generateDemoData() as unknown as AppState,
    },
  ),
)

function toLocalISO(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${toISODate(d)}T${p(d.getHours())}:${p(d.getMinutes())}:00`
}

/** Bugünün tarihi (yyyy-aa-gg) */
export const useToday = () => today()
