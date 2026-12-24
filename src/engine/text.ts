/** Motor içinde kullanılan metin yardımcıları (arayüzden bağımsız) */
import type { ISODate } from '../types'
import { parseDate, TR_MONTHS } from './dates'

const tl = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function formatTLPlain(n: number): string {
  return `${tl.format(n)} TL`
}

/** 1.250,00 TL · 300,00 USD */
export function formatMoneyPlain(n: number, currency = 'TRY'): string {
  return `${tl.format(n)} ${currency === 'TRY' ? 'TL' : currency}`
}

export function formatDateTR(value: ISODate): string {
  const d = parseDate(value)
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`
}

/** 2026-12-23 → "23 Aralık" */
export function formatDayMonthTR(value: ISODate): string {
  const d = parseDate(value)
  const m = TR_MONTHS[d.getMonth()]
  return `${d.getDate()} ${m[0].toLocaleUpperCase('tr-TR')}${m.slice(1)}`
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

const VOWELS = 'aeıioöuü'

/** Kelimenin son ünlüsü (büyük ünlü uyumu için); bulunamazsa 'e' */
function lastVowel(word: string): string {
  const w = word.toLocaleLowerCase('tr-TR')
  for (let i = w.length - 1; i >= 0; i--) if (VOWELS.includes(w[i])) return w[i]
  return 'e'
}

/** Dört yönlü uyum: a/ı → ı, e/i → i, o/u → u, ö/ü → ü */
function harmony4(v: string): string {
  return v === 'a' || v === 'ı' ? 'ı' : v === 'e' || v === 'i' ? 'i' : v === 'o' || v === 'u' ? 'u' : 'ü'
}

/** Son hecesi kalın görünse de ince ek alan alıntı kelimeler (ince "l" ile biten -al/-ol vb.) */
const FRONT_EXCEPTIONS = new Set(['dijital', 'medikal', 'global', 'total', 'final', 'normal', 'lokal', 'sosyal', 'ideal', 'metal', 'termal', 'kemal', 'hayal', 'alkol', 'gol', 'saat', 'kalp', 'rol'])

/** Özel ad + ilgi hâli eki: "Spil Komponent" → "Spil Komponent'in", "Ödemiş Yayla" → "Ödemiş Yayla'nın" */
export function genitiveTR(name: string): string {
  const trimmed = name.trim()
  const last = trimmed.toLocaleLowerCase('tr-TR').slice(-1)
  const endsVowel = VOWELS.includes(last)
  const lastWord = trimmed.toLocaleLowerCase('tr-TR').split(/\s+/).pop() ?? ''
  const v = FRONT_EXCEPTIONS.has(lastWord) ? (/[ou]/.test(lastVowel(lastWord)) ? 'ü' : 'i') : harmony4(lastVowel(trimmed))
  return `${trimmed}'${endsVowel ? 'n' : ''}${v}n`
}

/** Sayının okunuşundaki son kelimeye göre 3. tekil iyelik eki: 40 (kırk) → ı, 50 (elli) → si, 3 (üç) → ü */
const UNIT_SUFFIX = ['ı', 'i', 'si', 'ü', 'ü', 'i', 'sı', 'si', 'i', 'u'] // sıfır, bir, iki, üç, dört, beş, altı, yedi, sekiz, dokuz
const TEN_SUFFIX = ['', 'u', 'si', 'u', 'ı', 'si', 'ı', 'i', 'i', 'ı'] // on, yirmi, otuz, kırk, elli, altmış, yetmiş, seksen, doksan

export function numberPossessiveSuffix(n: number): string {
  let x = Math.abs(Math.trunc(n))
  if (x === 0) return 'ı'
  if (x % 10) return UNIT_SUFFIX[x % 10]
  if (x % 100) return TEN_SUFFIX[(x % 100) / 10]
  if (x % 1000) return 'ü' // yüz
  x = Math.trunc(x / 1000)
  if (x % 1000) return 'i' // bin
  x = Math.trunc(x / 1000)
  return x % 1000 ? 'u' : 'ı' // milyon / milyar
}

/**
 * Biçimlenmiş sayıya (ör. "%40", "%5,39", "1.250") kesme işaretiyle iyelik eki ekler:
 * "%40" → "%40'ı", "%5,39" → "%5,39'u". Ondalıklı sayıda virgülden sonraki kısım okunur.
 */
export function withNumberSuffix(formatted: string): string {
  const m = formatted.match(/(\d[\d.]*)(?:,(\d+))?(?!.*\d)/)
  if (!m) return formatted
  const n = Number((m[2] ?? m[1]).replace(/\./g, ''))
  return `${formatted}'${numberPossessiveSuffix(n)}`
}
