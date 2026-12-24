/** Pilotun verisi: yalnız bu cihazda, kendi anahtarında durur. Eski demonun "arly-demo" verisine dokunmaz. */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { answerMissing, applyList, type ApplyInput, type ApplyReport } from './mergeList'
import { localStamp, toISODate } from '../engine/dates'
import { paidSincePromise } from '../engine/promises'
import { formatDayMonthTR } from '../engine/text'
import { applyPayment, applyReply, type ReplyRecord } from './reply'
import { isSampleFile, isTrial } from '../samples'
import { sampleDay } from '../samples/day'
import { now } from './clock'
import { emptyData, makeId, type PendingMessage, type PilotData, type PilotSettings } from './model'

export const STORAGE_KEY = 'arly-pilot'

interface PilotStore extends PilotData {
  /** Kayıt cihaza yazılamadıysa kullanıcı görmeli */
  saveError: boolean
  /** Önceki kayıt okunamadı; bozuk hâli kenara kondu */
  loadError: boolean
  apply: (input: Omit<ApplyInput, 'now'>) => ApplyReport
  answerMissing: (ids: string[], paid: boolean) => void
  loadSample: () => void
  /** Örneği kapatır; ayarlar kalır */
  closeSample: () => void
  /** Yedekteki veriyle değiştirir */
  restore: (data: PilotData) => void
  /** Kullanıcı dosyanın indiğini onayladı */
  markBackup: (at: Date) => void
  remindLater: () => void
  setSettings: (s: Partial<PilotSettings>) => void
  setContact: (id: string, c: { phone?: string; email?: string }) => void
  addNote: (id: string, text: string) => void
  removeNote: (id: string, noteId: string) => void
  /** Mesaj dışarıda açıldı; henüz gönderilmiş sayılmaz */
  openMessage: (m: Omit<PendingMessage, 'at'>) => void
  /** Kullanıcının "Gönderdiniz mi?" cevabı */
  answerPending: (sent: boolean) => void
  /** Kullanıcının onayladığı cevap */
  saveReply: (id: string, reply: { body: string; received: string }, record: ReplyRecord) => void
  /** Söz verilen ödeme geldi */
  promisePaid: (promiseId: string) => void
  removePromise: (promiseId: string) => void
  resolveDispute: (disputeId: string) => void
  /** Son kaydın öncesi; yalnız açık sayfada tutulur */
  undo: (Pick<PilotData, 'invoices' | 'promises' | 'disputes' | 'messages'> & { text: string }) | null
  undoLast: () => void
  closeUndo: () => void
  clear: () => void
}

export const pickData = ({ backup, settings, pending, customers, invoices, promises, disputes, messages, uploads, sample }: PilotData): PilotData => ({ backup, settings, pending, customers, invoices, promises, disputes, messages, uploads, sample })

/** Yeni listenin ekleneceği veri: örnek veri gerçek listeyle karışmaz */
export const baseData = (s: PilotData, fileName: string): PilotData => (s.sample || (isTrial(s) && !isSampleFile(fileName)) ? { ...emptyData(), settings: s.settings } : pickData(s))

const setSaveError = (saveError: boolean) => {
  // Kayıt sırasında store güncellemesi iç içe girmesin
  queueMicrotask(() => {
    if (useStore.getState().saveError !== saveError) useStore.setState({ saveError })
  })
}

export const useStore = create<PilotStore>()(
  persist(
    (set, get) => {
    /** Kaydı yazar ve geri alınabilsin diye öncesini saklar */
    const record = (text: string, next: Partial<PilotData>) => {
      const { invoices, promises, disputes, messages } = get()
      set({ ...next, undo: { invoices, promises, disputes, messages, text } })
    }
    const nameOf = (id: string) => get().customers.find((c) => c.id === id)?.name ?? ''
    return {
      ...emptyData(),
      undo: null,
      saveError: false,
      loadError: false,
      apply: (input) => {
        const { data, report } = applyList(baseData(get(), input.fileName), { ...input, now: now() })
        set({ ...data, undo: null })
        // Yer azalınca tarayıcının bu kaydı kendiliğinden silmemesini iste; reddedilirse yedek hatırlatması kalır
        void globalThis.navigator?.storage?.persist?.().catch(() => false)
        return report
      },
      answerMissing: (ids, paid) => set({ ...answerMissing(pickData(get()), ids, paid, now()), undo: null }),
      loadSample: () => set({ undo: null, ...sampleDay(now()), settings: get().settings }),
      closeSample: () => set({ undo: null, ...emptyData(), settings: get().settings }),
      restore: (data) => set({ ...pickData(data), undo: null, loadError: false }),
      markBackup: (at) => set({ backup: { at: localStamp(at), later: '' } }),
      remindLater: () => set({ backup: { ...get().backup, later: toISODate(now()) } }),
      setSettings: (s) => set({ settings: { ...get().settings, ...s } }),
      setContact: (id, c) => set({ customers: get().customers.map((x) => (x.id === id ? { ...x, ...c } : x)) }),
      addNote: (id, text) => set({ customers: get().customers.map((x) => (x.id === id ? { ...x, notes: [{ id: makeId(), at: localStamp(now()), text }, ...x.notes] } : x)) }),
      removeNote: (id, noteId) => set({ customers: get().customers.map((x) => (x.id === id ? { ...x, notes: x.notes.filter((n) => n.id !== noteId) } : x)) }),
      openMessage: (m) => set({ pending: { ...m, at: localStamp(now()) } }),
      answerPending: (sent) => {
        const { pending, messages } = get()
        if (!pending) return
        set({ undo: null, pending: null, messages: sent ? [...messages, { ...pending, id: makeId(), direction: 'giden' }] : messages })
      },
      saveReply: (id, reply, r) => {
        const what = { soz: r.kind === 'soz' ? `${formatDayMonthTR(r.date)} sözü` : '', itiraz: 'itiraz', odendi: 'ödeme', belirsiz: 'cevap' }[r.kind]
        record(`${nameOf(id)}: ${what} kaydedildi.`, applyReply(pickData(get()), id, reply, r, now()))
      },
      promisePaid: (promiseId) => {
        const { promises, invoices } = get()
        const p = promises.find((x) => x.id === promiseId)!
        const today = toISODate(now())
        record(`${nameOf(p.customerId)}: ödeme kaydedildi.`, { invoices: applyPayment(invoices, p.invoiceIds, p.amount - paidSincePromise(p, invoices, today), today) })
      },
      removePromise: (promiseId) => {
        const p = get().promises.find((x) => x.id === promiseId)!
        record(`${nameOf(p.customerId)}: söz kaldırıldı.`, { promises: get().promises.filter((x) => x.id !== promiseId) })
      },
      resolveDispute: (disputeId) => {
        const d = get().disputes.find((x) => x.id === disputeId)!
        record(`${nameOf(d.customerId)}: itiraz kapandı.`, { disputes: get().disputes.map((x) => (x.id === disputeId ? { ...x, status: 'cozuldu', resolvedAt: toISODate(now()) } : x)) })
      },
      undoLast: () => {
        const { undo } = get()
        if (!undo) return
        const { text: _, ...before } = undo
        set({ ...before, undo: null })
      },
      closeUndo: () => set({ undo: null }),
      clear: () => {
        try {
          localStorage.removeItem(`${STORAGE_KEY}-okunamayan`)
        } catch { /* depolama kapalı */ }
        set({ ...emptyData(), undo: null, loadError: false })
      },
    }
    },
    {
      name: STORAGE_KEY,
      version: 1,
      partialize: (s) => pickData(s),
      storage: {
        getItem: (name) => {
          let raw: string | null = null
          try {
            raw = localStorage.getItem(name)
            return raw ? JSON.parse(raw) : null
          } catch {
            // Okunamayan kayıt üzerine yazılmadan önce kenara konur
            try {
              if (raw) localStorage.setItem(`${name}-okunamayan`, raw)
            } catch { /* depolama kapalı */ }
            queueMicrotask(() => useStore.setState(raw ? { loadError: true } : { saveError: true }))
            return null
          }
        },
        setItem: (name, value) => {
          try {
            localStorage.setItem(name, JSON.stringify(value))
            setSaveError(false)
          } catch {
            setSaveError(true)
          }
        },
        removeItem: (name) => localStorage.removeItem(name),
      },
    },
  ),
)

/** Uygulama iki sekmede açıksa eski sekme yeni kaydın üstüne yazmasın */
globalThis.addEventListener?.('storage', (e) => {
  if (e.key !== STORAGE_KEY || !e.newValue) return
  // Önce yeni kayıt okunur; önce yazılsaydı eski hâl onun üstüne giderdi
  void useStore.persist.rehydrate()
  if (useStore.getState().undo) useStore.setState({ undo: null })
})
