/** Motor içinde kullanılan metin yardımcıları (arayüzden bağımsız) */
import type { ISODate } from '../types'
import { parseDate } from './dates'

const tl = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function formatTLPlain(n: number): string {
  return `${tl.format(n)} TL`
}

export function formatDateTR(value: ISODate): string {
  const d = parseDate(value)
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`
}

/** Türkçe karakterleri sadeleştirip küçük harfe çevirir (karşılaştırma için) */
export function normalizeTR(s: string): string {
  return s
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const COMPANY_STOPWORDS = new Set([
  'san', 'sanayi', 've', 'tic', 'ticaret', 'as', 'a', 's', 'ltd', 'sti', 'limited', 'sirketi', 'anonim',
  'ith', 'ihr', 'ithalat', 'ihracat', 'paz', 'pazarlama', 'gida', 'insaat', 'urunleri', 'ltdsti',
])

export function companyTokens(name: string): string[] {
  return normalizeTR(name)
    .split(' ')
    .filter((t) => t.length > 1 && !COMPANY_STOPWORDS.has(t))
}

/** İki unvanın benzerliği 0–1 (anlamlı kelimelerin örtüşmesi) */
export function nameSimilarity(a: string, b: string): number {
  const ta = companyTokens(a)
  const tb = companyTokens(b)
  if (!ta.length || !tb.length) return 0
  let hits = 0
  for (const t of ta) if (tb.some((u) => u === t || (t.length >= 4 && (u.startsWith(t) || t.startsWith(u))))) hits++
  return hits / Math.min(ta.length, tb.length) * (Math.min(ta.length, tb.length) / Math.max(ta.length, tb.length)) ** 0.25
}
