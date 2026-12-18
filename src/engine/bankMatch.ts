/** Banka hareketi ↔ fatura eşleştirme: tutar, açıklamadaki fatura no ve unvan benzerliği */
import type { BankTransaction, Customer, Invoice } from '../types'
import { openAmount, round2 } from './invoices'
import { nameSimilarity, normalizeTR } from './text'

export interface MatchCandidate {
  customerId: string
  invoiceIds: string[]
  confidence: number
  reasons: string[]
}

export type MatchLevel = 'yuksek' | 'orta' | 'dusuk'

export function matchLevel(confidence: number): MatchLevel {
  if (confidence >= 0.85) return 'yuksek'
  if (confidence >= 0.55) return 'orta'
  return 'dusuk'
}

export const MATCH_LEVEL_LABEL: Record<MatchLevel, string> = {
  yuksek: 'Yüksek güven',
  orta: 'Kontrol edin',
  dusuk: 'Düşük güven',
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.01

/** Açıklamada geçen fatura numaralarını (tam ya da son 4–6 hane) bulur */
export function invoiceRefsIn(description: string, invoices: Invoice[]): Invoice[] {
  const text = description.toUpperCase().replace(/\s+/g, ' ')
  const found = invoices.filter((inv) => text.includes(inv.no.toUpperCase()))
  if (found.length) return found
  const digitGroups = [...text.matchAll(/(?<!\d)(\d{4,6})(?!\d)/g)].map((m) => m[1])
  return invoices.filter((inv) => digitGroups.some((g) => inv.no.endsWith(g) && g.length >= 4 && Number(g) > 0))
}

/** Küçük bir alt küme toplamı araması (en çok 4 fatura) */
function subsetsMatching(invoices: Invoice[], target: number, maxSize = 4): Invoice[][] {
  const out: Invoice[][] = []
  const list = invoices.slice(0, 12)
  const walk = (start: number, chosen: Invoice[], sum: number) => {
    if (chosen.length >= 2 && near(sum, target)) out.push([...chosen])
    if (chosen.length === maxSize || sum > target + 0.01) return
    for (let i = start; i < list.length; i++) {
      chosen.push(list[i])
      walk(i + 1, chosen, round2(sum + openAmount(list[i])))
      chosen.pop()
    }
  }
  walk(0, [], 0)
  return out
}

export function suggestMatches(tx: BankTransaction, invoices: Invoice[], customers: Customer[]): MatchCandidate[] {
  const open = invoices.filter((i) => openAmount(i) > 0)
  const text = `${tx.senderName} ${tx.description}`
  const simByCustomer = new Map(customers.map((c) => [c.id, Math.max(nameSimilarity(c.name, text), nameSimilarity(c.shortName, text))]))
  const refs = new Set(invoiceRefsIn(tx.description, open).map((i) => i.id))
  const candidates: MatchCandidate[] = []

  for (const inv of open) {
    const reasons: string[] = []
    let score = 0
    const sim = simByCustomer.get(inv.customerId) ?? 0
    const amt = openAmount(inv)
    if (refs.has(inv.id)) {
      score += 0.5
      reasons.push(`Açıklamada fatura no: ${inv.no}`)
    }
    if (near(tx.amount, amt)) {
      score += 0.3
      reasons.push('Tutar açık bakiyeyle birebir aynı')
    } else if (near(tx.amount, inv.amount)) {
      score += 0.25
      reasons.push('Tutar fatura tutarıyla aynı')
    } else if (tx.amount < amt && (refs.has(inv.id) || sim >= 0.6)) {
      score += 0.1
      reasons.push('Kısmi ödeme olabilir')
    }
    if (sim >= 0.5) {
      score += 0.35 * sim
      reasons.push(`Gönderen unvanı benzer (%${Math.round(sim * 100)})`)
    }
    if (score >= 0.3) candidates.push({ customerId: inv.customerId, invoiceIds: [inv.id], confidence: Math.min(0.99, round2(score)), reasons })
  }

  // Aynı müşterinin birden çok faturasını tek seferde ödemesi
  for (const c of customers) {
    const sim = simByCustomer.get(c.id) ?? 0
    if (sim < 0.6) continue
    const own = open.filter((i) => i.customerId === c.id).sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1))
    for (const subset of subsetsMatching(own, tx.amount).slice(0, 2)) {
      candidates.push({
        customerId: c.id,
        invoiceIds: subset.map((i) => i.id),
        confidence: Math.min(0.97, round2(0.3 + 0.35 * sim + 0.2)),
        reasons: [`${subset.length} faturanın toplamı tutarla aynı`, `Gönderen unvanı benzer (%${Math.round(sim * 100)})`],
      })
    }
  }

  return candidates.sort((a, b) => b.confidence - a.confidence).slice(0, 3)
}

/** Banka tutarını seçilen faturalara en eski vadeden başlayarak dağıtır */
export function allocatePayment(amount: number, invoices: Invoice[]): { invoiceId: string; amount: number }[] {
  let rest = amount
  const out: { invoiceId: string; amount: number }[] = []
  for (const inv of [...invoices].sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1))) {
    if (rest <= 0) break
    const take = round2(Math.min(rest, openAmount(inv)))
    if (take > 0) {
      out.push({ invoiceId: inv.id, amount: take })
      rest = round2(rest - take)
    }
  }
  return out
}

export { normalizeTR }
