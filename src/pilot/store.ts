/** Pilotun verisi: yalnız bu cihazda, kendi anahtarında durur. Eski demonun "arly-demo" verisine dokunmaz. */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { answerMissing, applyList, type ApplyInput, type ApplyReport } from './mergeList'
import { sampleDay } from '../samples/day'
import { now } from './clock'
import { emptyData, type PilotData } from './model'

export const STORAGE_KEY = 'arly-pilot'

interface PilotStore extends PilotData {
  /** Kayıt cihaza yazılamadıysa kullanıcı görmeli */
  saveError: boolean
  /** Önceki kayıt okunamadı; bozuk hâli kenara kondu */
  loadError: boolean
  apply: (input: Omit<ApplyInput, 'now'>) => ApplyReport
  answerMissing: (ids: string[], paid: boolean) => void
  loadSample: () => void
  clear: () => void
}

export const pickData = ({ customers, invoices, promises, disputes, messages, uploads, sample }: PilotData): PilotData => ({ customers, invoices, promises, disputes, messages, uploads, sample })

/** Yeni listenin ekleneceği veri: örnek veri gerçek listeyle karışmaz */
export const baseData = (s: PilotData): PilotData => (s.sample ? emptyData() : pickData(s))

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
      loadSample: () => set(sampleDay(now())),
      clear: () => set({ ...emptyData(), loadError: false }),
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
