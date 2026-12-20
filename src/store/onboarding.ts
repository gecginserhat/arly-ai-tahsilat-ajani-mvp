/**
 * Kullanım rehberi (onboarding) durumu. Örnek veriden ayrı saklanır:
 * "Örnek veriyi sıfırla" turu ya da karşılama ekranını yeniden göstermez.
 */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { TOUR_STEPS } from '../lib/onboarding'
import { demoNow } from '../lib/demoClock'

const p = (n: number) => String(n).padStart(2, '0')
/** Denetim kaydıyla aynı biçimde yerel zaman (yyyy-mm-ddThh:mm:ss) */
export function localNow(d = demoNow()) {
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

interface OnboardingState {
  welcomeSeen: boolean
  /** Tur açıkken gösterilen adım; kapalıyken null */
  step: number | null
  tourCompleted: boolean
  /** "İlk adımlar" listesi bu andan sonraki işlemleri sayar */
  checklistSince: string
  checklistHidden: boolean
  visited: string[]
  startTour: () => void
  skipWelcome: () => void
  next: () => void
  prev: () => void
  endTour: (completed: boolean) => void
  hideChecklist: () => void
  showChecklist: () => void
  markVisited: (path: string) => void
}

export const useOnboarding = create<OnboardingState>()(
  persist(
    (set, get) => ({
      welcomeSeen: false,
      step: null,
      tourCompleted: false,
      checklistSince: localNow(),
      checklistHidden: false,
      visited: [],
      startTour: () => set({ welcomeSeen: true, step: 0 }),
      skipWelcome: () => set({ welcomeSeen: true }),
      next: () => {
        const s = get().step
        if (s === null) return
        if (s >= TOUR_STEPS.length - 1) get().endTour(true)
        else set({ step: s + 1 })
      },
      prev: () => {
        const s = get().step
        if (s) set({ step: s - 1 })
      },
      endTour: (completed) => set((st) => ({ step: null, tourCompleted: st.tourCompleted || completed })),
      hideChecklist: () => set({ checklistHidden: true }),
      showChecklist: () => set({ checklistHidden: false, checklistSince: localNow(), visited: [] }),
      markVisited: (path) => {
        if (!get().visited.includes(path)) set((st) => ({ visited: [...st.visited, path] }))
      },
    }),
    {
      name: 'arly-onboarding',
      version: 1,
      // Açık kalmış bir tur sayfa yenilenince kaldığı yerden sürmesin
      partialize: ({ step: _step, ...rest }) => rest,
    },
  ),
)
