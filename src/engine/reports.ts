/** Raporlar için dönemsel seriler (saf fonksiyonlar) */
import type { Customer, ForecastSnapshot, ISODate, Invoice } from '../types'
import { addDays, addMonths, endOfMonth, startOfMonth, TR_MONTHS } from './dates'
import { round2 } from './invoices'
import { averageDelayDays, cei, collectionsBetween, dso, salesBetween } from './metrics'

export interface MonthRow {
  month: string
  label: string
  invoiced: number
  collected: number
  dso: number
  cei: number
  /** Ay devam ediyorsa true (tam ay değil) */
  partial: boolean
}

const monthLabel = (ym: string) => `${TR_MONTHS[Number(ym.slice(5, 7)) - 1].slice(0, 3)} ${ym.slice(2, 4)}`

/** Son `months` ayın faturalama, tahsilat, ay sonu DSO ve aylık CEI değerleri (içinde bulunulan ay dahil) */
export function monthlySeries(invoices: Invoice[], today: ISODate, months = 6): MonthRow[] {
  return Array.from({ length: months }, (_, i) => {
    const start = startOfMonth(addMonths(today, i - months + 1))
    const monthEnd = endOfMonth(start)
    const partial = monthEnd > today
    const end = partial ? today : monthEnd
    const before = addDays(start, -1)
    const ym = start.slice(0, 7)
    return {
      month: ym,
      label: monthLabel(ym) + (partial ? '*' : ''),
      invoiced: salesBetween(invoices, before, end),
      collected: collectionsBetween(invoices, before, end),
      dso: Math.round(dso(invoices, end)),
      cei: Math.round(cei(invoices, before, end)),
      partial,
    }
  })
}

export interface DelayRow {
  customerId: string
  name: string
  avgDelay: number
  paidCount: number
}

/** Ödenen faturalarda ortalama gecikmesi en yüksek müşteriler */
export function delayByCustomer(customers: Customer[], invoices: Invoice[], limit = 10): DelayRow[] {
  return customers
    .map((c) => {
      const own = invoices.filter((i) => i.customerId === c.id)
      return { customerId: c.id, name: c.shortName, avgDelay: Math.round(averageDelayDays(own)), paidCount: own.filter((i) => i.payments.length).length }
    })
    .filter((r) => r.paidCount > 0)
    .sort((a, b) => b.avgDelay - a.avgDelay)
    .slice(0, limit)
}

export interface AccuracyRow extends ForecastSnapshot {
  label: string
  /** Mutlak sapma yüzdesi */
  errorPct: number
}

export function forecastAccuracy(history: ForecastSnapshot[]): { rows: AccuracyRow[]; mape: number } {
  const rows = history.map((h) => ({ ...h, label: monthLabel(h.month), errorPct: h.actual ? round2((Math.abs(h.forecast - h.actual) / h.actual) * 100) : 0 }))
  const mape = rows.length ? round2(rows.reduce((s, r) => s + r.errorPct, 0) / rows.length) : 0
  return { rows, mape }
}
