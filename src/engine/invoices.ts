/** Fatura durumu ve açık bakiye hesapları */
import type { ISODate, Invoice, InvoiceStatus } from '../types'
import { diffDays } from './dates'

const EPS = 0.005

/** Belirli bir tarihe kadar yapılan tahsilat toplamı (tarih verilmezse tümü) */
export function paidAmount(inv: Invoice, asOf?: ISODate): number {
  return inv.payments.reduce((s, p) => (!asOf || p.date <= asOf ? s + p.amount : s), 0)
}

export function openAmount(inv: Invoice, asOf?: ISODate): number {
  if (asOf && inv.issueDate > asOf) return 0
  return Math.max(0, round2(inv.amount - paidAmount(inv, asOf)))
}

export function isOpen(inv: Invoice, asOf?: ISODate): boolean {
  return openAmount(inv, asOf) > EPS
}

/** Vadeden bu yana geçen gün; vadesi gelmemişse 0 */
export function daysOverdue(inv: Invoice, today: ISODate): number {
  return Math.max(0, diffDays(inv.dueDate, today))
}

export function invoiceStatus(inv: Invoice, today: ISODate): InvoiceStatus {
  const open = openAmount(inv)
  if (open <= EPS) return 'odendi'
  if (inv.dueDate < today) return 'gecikmis'
  return paidAmount(inv) > EPS ? 'kismi' : 'acik'
}

/** Faturanın tamamen kapandığı tarih (son tahsilat); kapanmadıysa undefined */
export function paidOffDate(inv: Invoice): ISODate | undefined {
  if (isOpen(inv)) return undefined
  return inv.payments.reduce<ISODate | undefined>((max, p) => (!max || p.date > max ? p.date : max), undefined)
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100
}

export const INVOICE_STATUS_LABEL: Record<InvoiceStatus, string> = {
  odendi: 'Ödendi',
  kismi: 'Kısmi ödendi',
  acik: 'Açık',
  gecikmis: 'Gecikmiş',
}
