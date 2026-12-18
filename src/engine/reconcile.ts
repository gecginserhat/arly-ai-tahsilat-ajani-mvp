/**
 * Banka eşleşmesinin diğer kayıtlara etkisi: hangi ödeme sözü kapanır,
 * ajan kullanıcıya ne yaptığını nasıl anlatır. Saf fonksiyonlar (test edilebilir).
 */
import type { ISODate, PaymentPromise } from '../types'
import { round2 } from './invoices'
import { formatDateTR, formatTLPlain, genitiveTR } from './text'

/**
 * Eşleşen faturalarla ilgili bekleyen sözler; hiçbiri o faturaları kapsamıyorsa
 * müşterinin en yakın tarihli bekleyen sözü (ödeme o söz için gelmiş sayılır).
 */
export function promisesSettledBy(pending: PaymentPromise[], invoiceIds: string[]): PaymentPromise[] {
  const related = pending.filter((p) => p.invoiceIds.some((id) => invoiceIds.includes(id)))
  if (related.length) return related
  return [...pending].sort((a, b) => (a.promisedDate < b.promisedDate ? -1 : 1)).slice(0, 1)
}

export interface KeptPromise {
  promisedDate: ISODate
  promised: number
  paid: number
}

export interface MatchOutcome {
  customerName: string
  kept: KeptPromise[]
  withdrawn: number
}

/** "fark yok" / "12.600,00 TL eksik" / "500,00 TL fazla" */
export function promiseDiffText(k: KeptPromise): string | undefined {
  const diff = round2(k.paid - k.promised)
  if (Math.abs(diff) < 0.01) return undefined
  return `söz ${formatTLPlain(k.promised)}, gelen ${formatTLPlain(k.paid)}: ${formatTLPlain(Math.abs(diff))} ${diff < 0 ? 'eksik' : 'fazla'}`
}

const shortDate = (d: ISODate) => formatDateTR(d).slice(0, 5)

/** Tek eşleşme için ajan özeti, ör. "Spil Komponent'in 27.12 sözü tutuldu olarak kapatıldı, 1 taslak geri çekildi." */
export function describeOutcome(o: MatchOutcome): string {
  const parts: string[] = []
  if (o.kept.length) {
    const dates = o.kept.map((k) => shortDate(k.promisedDate)).join(' ve ')
    const diffs = o.kept.map(promiseDiffText).filter(Boolean)
    parts.push(`${genitiveTR(o.customerName)} ${dates} ${o.kept.length > 1 ? 'sözleri' : 'sözü'} tutuldu olarak kapatıldı${diffs.length ? ` (${diffs.join('; ')})` : ''}`)
  }
  if (o.withdrawn) parts.push(`${o.kept.length ? '' : `${genitiveTR(o.customerName)} `}${o.withdrawn} taslak geri çekildi`)
  return parts.length ? `${parts.join(', ')}.` : ''
}

/** Toplu eşleşme için kısa özet */
export function describeOutcomes(list: MatchOutcome[]): string {
  const kept = list.reduce((s, o) => s + o.kept.length, 0)
  const withdrawn = list.reduce((s, o) => s + o.withdrawn, 0)
  const active = list.filter((o) => o.kept.length || o.withdrawn)
  if (active.length === 1) return describeOutcome(active[0])
  const parts: string[] = []
  if (kept) parts.push(`${kept} ödeme sözü tutuldu olarak kapatıldı`)
  if (withdrawn) parts.push(`${withdrawn} taslak geri çekildi`)
  return parts.length ? `${parts.join(', ')}.` : ''
}
