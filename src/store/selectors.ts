/** Türetilmiş veriler: skorlar, KPI'lar, tahmin, arama listesi. Saf motor fonksiyonlarını hafızalı çağırır. */
import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { buildCallList } from '../engine/callList'
import { addDays } from '../engine/dates'
import { cashForecast, type CustomerBehavior } from '../engine/forecast'
import { daysOverdue, openAmount, round2 } from '../engine/invoices'
import { aging, averageDelayDays, cei, dso, overdueAt, receivablesAt } from '../engine/metrics'
import { paymentScore, scoreInputFor, type ScoreResult } from '../engine/scoring'
import type { Segment } from '../types'
import { useStore } from './useStore'
import { demoToday } from '../lib/demoClock'

export const todayISO = () => demoToday()

export interface CustomerInsight extends ScoreResult {
  open: number
  overdue: number
  maxOverdueDays: number
  avgDelayDays: number
  openCount: number
  promiseKeepRate?: number
}

export function useInsights(): Map<string, CustomerInsight> {
  const { customers, invoices, promises, cheques } = useStore(useShallow((s) => ({ customers: s.customers, invoices: s.invoices, promises: s.promises, cheques: s.cheques })))
  return useMemo(() => {
    const today = todayISO()
    const map = new Map<string, CustomerInsight>()
    for (const c of customers) {
      const own = invoices.filter((i) => i.customerId === c.id)
      const result = paymentScore(scoreInputFor(c, invoices, promises, cheques, today))
      const openInv = own.filter((i) => openAmount(i) > 0)
      const kept = promises.filter((p) => p.customerId === c.id && p.status === 'tutuldu').length
      const broken = promises.filter((p) => p.customerId === c.id && p.status === 'bozuldu').length
      map.set(c.id, {
        ...result,
        open: round2(openInv.reduce((s, i) => s + openAmount(i), 0)),
        overdue: round2(openInv.filter((i) => i.dueDate < today).reduce((s, i) => s + openAmount(i), 0)),
        maxOverdueDays: openInv.reduce((m, i) => Math.max(m, daysOverdue(i, today)), 0),
        avgDelayDays: averageDelayDays(own),
        openCount: openInv.length,
        promiseKeepRate: kept + broken ? kept / (kept + broken) : undefined,
      })
    }
    return map
  }, [customers, invoices, promises, cheques])
}

export function useSegments(): Map<string, Segment> {
  const insights = useInsights()
  return useMemo(() => new Map([...insights].map(([id, i]) => [id, i.segment])), [insights])
}

export function useKpis() {
  const invoices = useStore((s) => s.invoices)
  return useMemo(() => {
    const today = todayISO()
    const ago = (d: number) => addDays(today, -d)
    // 12 haftalık trend (her hafta sonundaki değer)
    const weeks = Array.from({ length: 12 }, (_, i) => ago((11 - i) * 7))
    return {
      receivables: receivablesAt(invoices, today),
      receivablesPrev: receivablesAt(invoices, ago(30)),
      overdue: overdueAt(invoices, today),
      overduePrev: overdueAt(invoices, ago(30)),
      dso: dso(invoices, today),
      dsoPrev: dso(invoices, ago(30)),
      cei: cei(invoices, ago(90), today),
      ceiPrev: cei(invoices, ago(120), ago(30)),
      aging: aging(invoices, today),
      trendReceivables: weeks.map((w) => receivablesAt(invoices, w)),
      trendOverdue: weeks.map((w) => overdueAt(invoices, w)),
      trendDso: weeks.map((w) => dso(invoices, w)),
      trendCei: weeks.map((w) => cei(invoices, addDays(w, -90), w)),
    }
  }, [invoices])
}

export function useForecast(horizonDays = 30) {
  const { invoices, promises, cheques } = useStore(useShallow((s) => ({ invoices: s.invoices, promises: s.promises, cheques: s.cheques })))
  const insights = useInsights()
  return useMemo(() => {
    const behavior = new Map<string, CustomerBehavior>(
      [...insights].map(([id, i]) => [id, { avgDelayDays: i.avgDelayDays, segment: i.segment, promiseKeepRate: i.promiseKeepRate }]),
    )
    return cashForecast({ invoices, promises, cheques, behavior, today: todayISO(), horizonDays })
  }, [invoices, promises, cheques, insights, horizonDays])
}

export function useCallList() {
  const s = useStore(
    useShallow((st) => ({
      customers: st.customers, invoices: st.invoices, promises: st.promises, cheques: st.cheques,
      disputes: st.disputes, messages: st.messages, callLogs: st.callLogs, replies: st.replies,
    })),
  )
  const segments = useSegments()
  return useMemo(() => buildCallList({ ...s, segments, today: todayISO() }), [s, segments])
}

/** Menüdeki sayaçlar */
export function useNavCounts(): Record<string, number> {
  const s = useStore(
    useShallow((st) => ({
      drafts: st.drafts.filter((d) => d.status === 'bekliyor').length,
      replies: st.replies.filter((r) => !r.handled).length,
      bank: st.bankTransactions.filter((t) => t.status === 'eslesmedi').length,
      disputes: st.disputes.filter((d) => d.status !== 'cozuldu').length,
      promises: st.promises.filter((p) => p.status === 'bekliyor').length,
    })),
  )
  const calls = useCallList().length
  return {
    '/onay-kuyrugu': s.drafts,
    '/gelen-cevaplar': s.replies,
    '/arama-listesi': calls,
    '/banka-mutabakati': s.bank,
    '/itirazlar': s.disputes,
    '/odeme-sozleri': s.promises,
  }
}

export function useCustomerMap() {
  const customers = useStore((s) => s.customers)
  return useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers])
}

export function useInvoiceMap() {
  const invoices = useStore((s) => s.invoices)
  return useMemo(() => new Map(invoices.map((i) => [i.id, i])), [invoices])
}

export function useMemberName() {
  const team = useStore((s) => s.team)
  return (id: string) => (id === 'agent' ? 'Arly ajanı' : team.find((t) => t.id === id)?.name ?? '—')
}

/** Bugün insan eliyle tamamlanmış sayılan işlemler (denetim kaydından) */
const DONE_ACTIONS = ['Taslak', 'Cevap işlendi', 'Arama kaydedildi', 'Banka hareketi eşleştirildi', 'Ödeme sözü kaydedildi', 'İtiraz kaydı açıldı', 'Görev tamamlandı']

export type WorkKey = 'taslak' | 'arama' | 'cevap' | 'soz' | 'banka' | 'cek'
export interface WorkItem { key: WorkKey; n: number; label: string; to: string }

/**
 * Bugünün işleri — Genel bakış başlığı, "Bugünün işleri" kartı ve kenar çubuğundaki
 * "Bugünün ilerlemesi" aynı kaynaktan okur.
 */
export function useTodayWork(): { items: WorkItem[]; remaining: number; done: number; total: number } {
  const counts = useNavCounts()
  const today = todayISO()
  const s = useStore(
    useShallow((st) => ({
      promisesToday: st.promises.filter((p) => p.status === 'bekliyor' && p.promisedDate === today).length,
      chequesSoon: st.cheques.filter((c) => (c.status === 'portfoyde' || c.status === 'tahsilde') && c.dueDate >= today && c.dueDate <= addDays(today, 7)).length,
      done: st.audit.filter((a) => a.actorId !== 'agent' && a.at.startsWith(today) && DONE_ACTIONS.some((d) => a.action.startsWith(d))).length,
    })),
  )
  const items: WorkItem[] = [
    { key: 'taslak', n: counts['/onay-kuyrugu'], label: 'Onay bekleyen mesaj taslağı', to: '/onay-kuyrugu' },
    { key: 'arama', n: counts['/arama-listesi'], label: 'Bugün aranacak müşteri', to: '/arama-listesi' },
    { key: 'cevap', n: counts['/gelen-cevaplar'], label: 'İşlenmemiş müşteri cevabı', to: '/gelen-cevaplar' },
    { key: 'soz', n: s.promisesToday, label: 'Bugün vadesi gelen ödeme sözü', to: '/odeme-sozleri' },
    { key: 'banka', n: counts['/banka-mutabakati'], label: 'Eşleşme bekleyen banka hareketi', to: '/banka-mutabakati' },
    { key: 'cek', n: s.chequesSoon, label: '7 gün içinde vadesi gelen çek/senet', to: '/cek-senet' },
  ]
  const remaining = items.reduce((sum, i) => sum + i.n, 0)
  return { items, remaining, done: s.done, total: remaining + s.done }
}
