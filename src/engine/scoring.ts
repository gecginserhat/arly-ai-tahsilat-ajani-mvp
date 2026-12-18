/**
 * Ödeme skoru (0–100) ve segment (A–D).
 * Girdiler: ortalama gecikme, bozulan söz sayısı, açık bakiye/limit oranı, karşılıksız çek geçmişi,
 * şu an vadesi geçmiş en eski faturanın yaşı.
 */
import type { Cheque, Customer, ISODate, Invoice, PaymentPromise, Segment } from '../types'
import { daysOverdue, openAmount } from './invoices'
import { averageDelayDays } from './metrics'

export interface ScoreInput {
  avgDelayDays: number
  brokenPromises: number
  keptPromises: number
  /** açık bakiye / kredi limiti (0–∞) */
  utilization: number
  bouncedCheques: number
  maxOverdueDays: number
}

export interface ScoreFactor {
  label: string
  penalty: number
}

export interface ScoreResult {
  score: number
  segment: Segment
  factors: ScoreFactor[]
}

export function segmentFor(score: number): Segment {
  if (score >= 80) return 'A'
  if (score >= 60) return 'B'
  if (score >= 40) return 'C'
  return 'D'
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

export function paymentScore(input: ScoreInput): ScoreResult {
  const factors: ScoreFactor[] = [
    // 0 gün gecikme → 0 ceza; 30+ gün → 40 puan ceza
    { label: 'Ortalama gecikme', penalty: clamp((input.avgDelayDays / 30) * 40, 0, 40) },
    // her bozulan söz 10 puan (en çok 20); tutulan sözler cezayı biraz azaltır
    { label: 'Bozulan ödeme sözü', penalty: clamp(input.brokenPromises * 10 - input.keptPromises * 2, 0, 20) },
    // limit kullanımı %50'ye kadar cezasız, %110'da 15 puan
    { label: 'Limit kullanımı', penalty: clamp(((input.utilization - 0.5) / 0.6) * 15, 0, 15) },
    // her karşılıksız çek 15 puan (en çok 25)
    { label: 'Karşılıksız çek/senet', penalty: clamp(input.bouncedCheques * 15, 0, 25) },
    // açık gecikme: 60+ gün → 15 puan
    { label: 'Güncel gecikme', penalty: clamp((input.maxOverdueDays / 60) * 15, 0, 15) },
  ].map((f) => ({ ...f, penalty: Math.round(f.penalty * 10) / 10 }))

  const score = Math.round(clamp(100 - factors.reduce((s, f) => s + f.penalty, 0), 0, 100))
  return { score, segment: segmentFor(score), factors: factors.filter((f) => f.penalty > 0) }
}

/** Müşterinin ham verisinden skor girdilerini çıkarır */
export function scoreInputFor(
  customer: Customer,
  invoices: Invoice[],
  promises: PaymentPromise[],
  cheques: Cheque[],
  today: ISODate,
): ScoreInput {
  const own = invoices.filter((i) => i.customerId === customer.id)
  const ownPromises = promises.filter((p) => p.customerId === customer.id)
  const open = own.reduce((s, i) => s + openAmount(i), 0)
  const maxOverdue = own.reduce((m, i) => (openAmount(i) > 0 ? Math.max(m, daysOverdue(i, today)) : m), 0)
  return {
    avgDelayDays: averageDelayDays(own),
    brokenPromises: ownPromises.filter((p) => p.status === 'bozuldu').length,
    keptPromises: ownPromises.filter((p) => p.status === 'tutuldu').length,
    utilization: customer.creditLimit > 0 ? open / customer.creditLimit : 0,
    bouncedCheques: cheques.filter(
      (c) => c.customerId === customer.id && (c.status === 'karsiliksiz' || c.status === 'protestolu'),
    ).length,
    maxOverdueDays: maxOverdue,
  }
}

export const SEGMENT_INFO: Record<Segment, { label: string; description: string }> = {
  A: { label: 'A · Güvenilir', description: 'Zamanında öder, nazik hatırlatma yeterli.' },
  B: { label: 'B · İzlenmeli', description: 'Ara sıra gecikir, düzenli takip gerekir.' },
  C: { label: 'C · Riskli', description: 'Sık gecikir, telefonla takip önerilir.' },
  D: { label: 'D · Yüksek risk', description: 'Ciddi gecikme ve bozulan söz geçmişi; yönetici takibi.' },
}
