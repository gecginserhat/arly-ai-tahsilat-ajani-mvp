import { create } from 'zustand'

export type ToastTone = 'basari' | 'bilgi' | 'uyari' | 'hata'

export interface Toast {
  id: number
  title: string
  description?: string
  tone: ToastTone
}

interface ToastState {
  toasts: Toast[]
  push: (t: Omit<Toast, 'id'>) => void
  dismiss: (id: number) => void
}

let next = 1

export const useToasts = create<ToastState>((set, get) => ({
  toasts: [],
  push: (t) => {
    const id = next++
    set({ toasts: [...get().toasts.slice(-3), { ...t, id }] })
    setTimeout(() => get().dismiss(id), (t.description?.length ?? 0) > 90 ? 7000 : 4200)
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}))

/** Bileşen dışından da çağrılabilen kısayol */
export const toast = (title: string, description?: string, tone: ToastTone = 'basari') =>
  useToasts.getState().push({ title, description, tone })
