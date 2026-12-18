/** Nakit tahmini: açık faturalar × müşterinin ödeme davranışı + ödeme sözleri + portföydeki çek/senetler */
import type { Cheque, ISODate, Invoice, PaymentPromise, Segment } from '../types'
import { addDays, diffDays } from './dates'
import { openAmount, round2 } from './invoices'

export interface CustomerBehavior {
  avgDelayDays: number
  segment: Segment
  /** tutulan / (tutulan + bozulan) söz oranı */
  promiseKeepRate?: number
}

export type ForecastSource = 'fatura' | 'soz' | 'cek'

export interface ForecastItem {
  date: ISODate
  amount: number
  probability: number
  expected: number
  source: ForecastSource
  customerId: string
  refId: string
}

export interface ForecastDay {
  date: ISODate
  fatura: number
  soz: number
  cek: number
  total: number
  cumulative: number
}

export interface ForecastResult {
  days: ForecastDay[]
  items: ForecastItem[]
  total: number
  bySource: Record<ForecastSource, number>
}

/** Segmente göre ödeme olasılığı */
const SEGMENT_PROB: Record<Segment, number> = { A: 0.95, B: 0.85, C: 0.65, D: 0.4 }
/** Vadesi geçmişse bugünden itibaren beklenen ek gecikme */
const CATCH_UP_DAYS: Record<Segment, number> = { A: 3, B: 7, C: 14, D: 25 }

export interface ForecastInput {
  invoices: Invoice[]
  promises: PaymentPromise[]
  cheques: Cheque[]
  behavior: Map<string, CustomerBehavior>
  today: ISODate
  horizonDays?: number
}

export function cashForecast(input: ForecastInput): ForecastResult {
  const { today } = input
  const horizon = input.horizonDays ?? 30
  const end = addDays(today, horizon - 1)
  const items: ForecastItem[] = []
  const fallback: CustomerBehavior = { avgDelayDays: 10, segment: 'B' }

  const pendingPromises = input.promises.filter((p) => p.status === 'bekliyor')
  const activeCheques = input.cheques.filter((c) => c.status === 'portfoyde' || c.status === 'tahsilde')
  const coveredByPromise = new Set(pendingPromises.flatMap((p) => p.invoiceIds))
  const coveredByCheque = new Set(activeCheques.flatMap((c) => c.invoiceIds))

  for (const inv of input.invoices) {
    const open = openAmount(inv)
    if (open <= 0 || coveredByPromise.has(inv.id) || coveredByCheque.has(inv.id)) continue
    const b = input.behavior.get(inv.customerId) ?? fallback
    let date = addDays(inv.dueDate, Math.round(b.avgDelayDays))
    if (date < today) date = addDays(today, CATCH_UP_DAYS[b.segment])
    let probability = SEGMENT_PROB[b.segment]
    const overdue = diffDays(inv.dueDate, today)
    if (overdue > 90) probability *= 0.5
    else if (overdue > 60) probability *= 0.75
    if (date > end) continue
    items.push({ date, amount: open, probability, expected: round2(open * probability), source: 'fatura', customerId: inv.customerId, refId: inv.id })
  }

  for (const p of pendingPromises) {
    const b = input.behavior.get(p.customerId) ?? fallback
    const keep = b.promiseKeepRate ?? 0.75
    const late = p.promisedDate < today
    const date = late ? addDays(today, 3) : p.promisedDate
    if (date > end) continue
    const probability = late ? Math.min(0.3, keep) : keep
    items.push({ date, amount: p.amount, probability, expected: round2(p.amount * probability), source: 'soz', customerId: p.customerId, refId: p.id })
  }

  for (const c of activeCheques) {
    if (c.dueDate > end) continue
    const b = input.behavior.get(c.customerId) ?? fallback
    const date = c.dueDate < today ? today : c.dueDate
    const probability = b.segment === 'D' ? 0.8 : b.segment === 'C' ? 0.9 : 0.97
    items.push({ date, amount: c.amount, probability, expected: round2(c.amount * probability), source: 'cek', customerId: c.customerId, refId: c.id })
  }

  const days: ForecastDay[] = []
  let cumulative = 0
  for (let i = 0; i < horizon; i++) {
    const date = addDays(today, i)
    const dayItems = items.filter((it) => it.date === date)
    const sum = (s: ForecastSource) => round2(dayItems.filter((it) => it.source === s).reduce((a, it) => a + it.expected, 0))
    const fatura = sum('fatura'), soz = sum('soz'), cek = sum('cek')
    const total = round2(fatura + soz + cek)
    cumulative = round2(cumulative + total)
    days.push({ date, fatura, soz, cek, total, cumulative })
  }

  const bySource = {
    fatura: round2(days.reduce((s, d) => s + d.fatura, 0)),
    soz: round2(days.reduce((s, d) => s + d.soz, 0)),
    cek: round2(days.reduce((s, d) => s + d.cek, 0)),
  }
  return { days, items, total: cumulative, bySource }
}
