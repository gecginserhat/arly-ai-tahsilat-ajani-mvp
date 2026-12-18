/** Ödeme sözü durum güncellemesi: tutuldu mu, bozuldu mu? */
import type { ISODate, Invoice, PaymentPromise, PromiseStatus } from '../types'
import { addDays } from './dates'
import { round2 } from './invoices'

export const PROMISE_STATUS_LABEL: Record<PromiseStatus, string> = {
  bekliyor: 'Bekliyor',
  tutuldu: 'Tutuldu',
  bozuldu: 'Bozuldu',
}

/** Sözden sonra ilgili faturalara yapılan tahsilat */
export function paidSincePromise(p: PaymentPromise, invoices: Invoice[], asOf: ISODate): number {
  const created = p.createdAt.slice(0, 10)
  let sum = 0
  for (const inv of invoices) {
    if (!p.invoiceIds.includes(inv.id)) continue
    for (const pay of inv.payments) if (pay.date >= created && pay.date <= asOf) sum += pay.amount
  }
  return round2(sum)
}

/**
 * Bekleyen sözleri değerlendirir:
 * - söz tutarının %95'i tahsil edildiyse → tutuldu
 * - söz tarihi geçtiyse (1 gün tolerans) ve tahsilat yoksa → bozuldu
 */
export function evaluatePromise(p: PaymentPromise, invoices: Invoice[], today: ISODate): PromiseStatus {
  if (p.status !== 'bekliyor') return p.status
  if (paidSincePromise(p, invoices, today) >= p.amount * 0.95) return 'tutuldu'
  if (addDays(p.promisedDate, 1) < today) return 'bozuldu'
  return 'bekliyor'
}
