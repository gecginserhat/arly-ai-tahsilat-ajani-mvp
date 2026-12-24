/** Pilotun verisi: yalnız bu cihazda, kendi anahtarında durur. Eski demonun "arly-demo" verisine dokunmaz. */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { answerMissing, applyList, type ApplyInput, type ApplyReport } from './mergeList'
import { localStamp } from '../engine/dates'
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
  setSettings: (s: Partial<PilotSettings>) => void
  setContact: (id: string, c: { phone?: string; email?: string }) => void
  addNote: (id: string, text: string) => void
  removeNote: (id: string, noteId: string) => void
  /** Mesaj dışarıda açıldı; henüz gönderilmiş sayılmaz */
  openMessage: (m: Omit<PendingMessage, 'at'>) => void
  /** Kullanıcının "Gönderdiniz mi?" cevabı */
  answerPending: (sent: boolean) => void
  clear: () => void
}

export const pickData = ({ settings, pending, customers, invoices, promises, disputes, messages, uploads, sample }: PilotData): PilotData => ({ settings, pending, customers, invoices, promises, disputes, messages, uploads, sample })

/** Yeni listenin ekleneceği veri: örnek veri gerçek listeyle karışmaz */
export const baseData = (s: PilotData): PilotData => (s.sample ? { ...emptyData(), settings: s.settings } : pickData(s))

const setSaveError = (saveError: boolean) => {
  // Kayıt sırasında store güncellemesi iç içe girmesin
  queueMicrotask(() => {
    if (useStore.getState().saveError !== saveError) useStore.setState({ saveError })
  })
}

export const useStore = create<PilotStore>()(
  persist(
    (set, get) => ({
      ...emptyData(),
      saveError: false,
      loadError: false,
      apply: (input) => {
        const { data, report } = applyList(baseData(get()), { ...input, now: now() })
        set(data)
        return report
      },
      answerMissing: (ids, paid) => set(answerMissing(pickData(get()), ids, paid, now())),
      loadSample: () => set({ ...sampleDay(now()), settings: get().settings }),
      closeSample: () => set({ ...emptyData(), settings: get().settings }),
      restore: (data) => set({ ...pickData(data), loadError: false }),
      setSettings: (s) => set({ settings: { ...get().settings, ...s } }),
      setContact: (id, c) => set({ customers: get().customers.map((x) => (x.id === id ? { ...x, ...c } : x)) }),
      addNote: (id, text) => set({ customers: get().customers.map((x) => (x.id === id ? { ...x, notes: [{ id: makeId(), at: localStamp(now()), text }, ...x.notes] } : x)) }),
      removeNote: (id, noteId) => set({ customers: get().customers.map((x) => (x.id === id ? { ...x, notes: x.notes.filter((n) => n.id !== noteId) } : x)) }),
      openMessage: (m) => set({ pending: { ...m, at: localStamp(now()) } }),
      answerPending: (sent) => {
        const { pending, messages } = get()
        if (!pending) return
        set({ pending: null, messages: sent ? [...messages, { ...pending, id: makeId(), direction: 'giden' }] : messages })
      },
      clear: () => {
        try {
          localStorage.removeItem(`${STORAGE_KEY}-okunamayan`)
        } catch { /* depolama kapalı */ }
        set({ ...emptyData(), loadError: false })
      },
    }),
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
