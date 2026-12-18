/** Yaşlandırma, DSO ve CEI hesapları */
import type { ISODate, Invoice } from '../types'
import { addDays, diffDays } from './dates'
import { openAmount, round2 } from './invoices'

export type AgingKey = 'vadesi_gelmemis' | 'g0_30' | 'g31_60' | 'g61_90' | 'g90_plus'

export interface AgingBucket {
  key: AgingKey
  label: string
  amount: number
  count: number
}

export const AGING_LABELS: Record<AgingKey, string> = {
  vadesi_gelmemis: 'Vadesi gelmemiş',
  g0_30: '1–30 gün',
  g31_60: '31–60 gün',
  g61_90: '61–90 gün',
  g90_plus: '90+ gün',
}

export function agingKey(daysOverdue: number): AgingKey {
  if (daysOverdue <= 0) return 'vadesi_gelmemis'
  if (daysOverdue <= 30) return 'g0_30'
  if (daysOverdue <= 60) return 'g31_60'
  if (daysOverdue <= 90) return 'g61_90'
  return 'g90_plus'
}

/** Açık bakiyeleri vadeden bu yana geçen güne göre gruplar */
export function aging(invoices: Invoice[], today: ISODate): AgingBucket[] {
  const keys: AgingKey[] = ['vadesi_gelmemis', 'g0_30', 'g31_60', 'g61_90', 'g90_plus']
  const map = new Map(keys.map((k) => [k, { key: k, label: AGING_LABELS[k], amount: 0, count: 0 }]))
  for (const inv of invoices) {
    const open = openAmount(inv, today)
    if (open <= 0) continue
    const b = map.get(agingKey(diffDays(inv.dueDate, today)))!
    b.amount = round2(b.amount + open)
    b.count++
  }
  return keys.map((k) => map.get(k)!)
}

/** Belirli bir tarihteki toplam alacak bakiyesi */
export function receivablesAt(invoices: Invoice[], asOf: ISODate): number {
  return round2(invoices.reduce((s, inv) => s + openAmount(inv, asOf), 0))
}

/** Belirli bir tarihte vadesi geçmiş alacak */
export function overdueAt(invoices: Invoice[], asOf: ISODate): number {
  return round2(invoices.reduce((s, inv) => (inv.dueDate < asOf ? s + openAmount(inv, asOf) : s), 0))
}

/** Dönemde kesilen faturaların toplamı (from hariç, to dahil) */
export function salesBetween(invoices: Invoice[], from: ISODate, to: ISODate): number {
  return round2(invoices.reduce((s, inv) => (inv.issueDate > from && inv.issueDate <= to ? s + inv.amount : s), 0))
}

/** Dönemde yapılan tahsilat (from hariç, to dahil) */
export function collectionsBetween(invoices: Invoice[], from: ISODate, to: ISODate): number {
  let sum = 0
  for (const inv of invoices) for (const p of inv.payments) if (p.date > from && p.date <= to) sum += p.amount
  return round2(sum)
}

/**
 * DSO (Days Sales Outstanding) = (dönem sonu alacak / dönem satışları) × gün sayısı
 * Varsayılan dönem 90 gündür.
 */
export function dso(invoices: Invoice[], asOf: ISODate, periodDays = 90): number {
  const from = addDays(asOf, -periodDays)
  const sales = salesBetween(invoices, from, asOf)
  if (sales <= 0) return 0
  return round2((receivablesAt(invoices, asOf) / sales) * periodDays)
}

/**
 * CEI (Collection Effectiveness Index), yüzde:
 * (dönem başı alacak + dönem satışları − dönem sonu alacak)
 * ÷ (dönem başı alacak + dönem satışları − dönem sonu vadesi gelmemiş alacak) × 100
 */
export function cei(invoices: Invoice[], from: ISODate, to: ISODate): number {
  const begin = receivablesAt(invoices, from)
  const sales = salesBetween(invoices, from, to)
  const end = receivablesAt(invoices, to)
  const endCurrent = round2(end - overdueAt(invoices, to))
  const denominator = begin + sales - endCurrent
  if (denominator <= 0) return 100
  return round2(Math.min(100, Math.max(0, ((begin + sales - end) / denominator) * 100)))
}

/** Tahsil edilen faturaların ağırlıklı ortalama gecikmesi (gün) */
export function averageDelayDays(invoices: Invoice[]): number {
  let weighted = 0
  let total = 0
  for (const inv of invoices) {
    for (const p of inv.payments) {
      weighted += Math.max(0, diffDays(inv.dueDate, p.date)) * p.amount
      total += p.amount
    }
  }
  return total > 0 ? round2(weighted / total) : 0
}
