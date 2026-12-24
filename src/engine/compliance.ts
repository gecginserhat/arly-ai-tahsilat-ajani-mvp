/**
 * Uyum kontrolü: mesaj onaylanmadan önce gösterilecek uyarılar.
 * Mesai saati, hafta sonu, sıklık sınırı, tehditkâr ifade, kişisel veri, açık itiraz ve bekleyen söz.
 */
import type { Dispute, Message, PaymentPromise, Settings } from '../types'
import { addDays, isWeekend, nextBusinessDay, toISODate } from './dates'
import { formatDateTR } from './text'

export type ComplianceLevel = 'engel' | 'uyari' | 'bilgi'

export interface ComplianceIssue {
  code: string
  level: ComplianceLevel
  message: string
}

/** Kelime başı; \b Türkçe harflerde yanlış çalışır. Metin önce Türkçe kurallarla küçük harfe çevrilir. */
const word = (p: string) => new RegExp(`(?<!\\p{L})(?:${p})\\p{L}*`, 'u')

/** Tehditkâr / baskı içeren ifadeler (yasal olarak riskli, itibar zedeleyici) */
const THREAT_PATTERNS: [RegExp, string][] = [
  [word('icra(?!at)|hacz|haciz'), 'icra/haciz'],
  [word('mahkeme|dava aç'), 'mahkeme'],
  [word('avukat'), 'avukat'],
  [word('kara ?liste'), 'kara liste'],
  [word('sonuçlarına katlan'), 'sonuçlarına katlanma'],
  [word('rezil|teşhir|ifşa'), 'teşhir/ifşa'],
  [word('ailenize|ailene|işyerinize gel|kapınıza gel'), 'kişisel baskı'],
  [word('son (?:uyarı|kez)'), 'son uyarı'],
]

/** Hatırlatma mesajı tanıtım içeremez; tanıtım ticari ileti sayılır ve ayrı izin ister */
const PROMO_PATTERNS: [RegExp, string][] = [
  [word('kampanya'), 'kampanya'],
  [word('indirim'), 'indirim'],
  [word('promosyon'), 'promosyon'],
  [word('hediye'), 'hediye'],
  [word('fırsat'), 'fırsat'],
  [word('size özel|yeni ürün|yeni sezon'), 'ürün tanıtımı'],
]

const LEGAL_PATTERNS = word('yasal (?:yol|süreç|takip|işlem)|hukuki (?:süreç|işlem|yol)')

/** Metindeki baskı ve tanıtım ifadeleri (engeller), yasal süreç ifadesi (uyarır) */
export function riskyLanguage(body: string): { threats: string[]; promos: string[]; legal: boolean } {
  const text = body.toLocaleLowerCase('tr-TR')
  // "ICRA", "KAMPANYA" gibi İngilizce klavyeyle yazılmış büyük harfler de yakalansın
  const plain = body.toLowerCase()
  const hits = (list: [RegExp, string][]) => list.filter(([re]) => re.test(text) || re.test(plain)).map(([, label]) => label)
  return { threats: hits(THREAT_PATTERNS), promos: hits(PROMO_PATTERNS), legal: LEGAL_PATTERNS.test(text) }
}

export interface ComplianceInput {
  body: string
  customerId: string
  invoiceIds: string[]
  now: Date
  settings: Settings
  messages: Message[]
  disputes: Dispute[]
  promises: PaymentPromise[]
}

function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + (m || 0)
}

/** Gönderim penceresi dışındaysa bir sonraki uygun zamanı döner */
export function nextSendSlot(now: Date, settings: Settings): Date | undefined {
  const minutes = now.getHours() * 60 + now.getMinutes()
  const start = minutesOf(settings.sendWindowStart)
  const end = minutesOf(settings.sendWindowEnd)
  const weekendBlocked = settings.weekdaysOnly && isWeekend(now)
  if (!weekendBlocked && minutes >= start && minutes < end) return undefined
  let day = toISODate(now)
  if (minutes >= end || weekendBlocked) day = addDays(day, 1)
  if (settings.weekdaysOnly) day = nextBusinessDay(day)
  const [y, mo, d] = day.split('-').map(Number)
  return new Date(y, mo - 1, d, Math.floor(start / 60), start % 60)
}

export function checkCompliance(input: ComplianceInput): ComplianceIssue[] {
  const issues: ComplianceIssue[] = []
  const { now, settings } = input

  const slot = nextSendSlot(now, settings)
  if (slot) {
    issues.push({
      code: 'mesai_disi',
      level: 'uyari',
      message: 'Şu an mesai saatleri dışında. Müşteriye mesai saatinde yazmak daha uygun olur.',
    })
  }

  const outgoing = input.messages
    .filter((m) => m.customerId === input.customerId && m.direction === 'giden' && m.channel !== 'phone')
    .sort((a, b) => (a.at < b.at ? 1 : -1))
  const weekAgo = now.getTime() - 7 * 86_400_000
  const lastWeek = outgoing.filter((m) => new Date(m.at).getTime() >= weekAgo).length
  if (lastWeek >= settings.maxMessagesPerWeek) {
    issues.push({ code: 'siklik', level: 'uyari', message: `Bu müşteriye son 7 günde ${lastWeek} mesaj gönderdiniz. Cevap için biraz beklemek iyi olabilir.` })
  } else if (outgoing[0]) {
    const hours = (now.getTime() - new Date(outgoing[0].at).getTime()) / 3_600_000
    if (hours < settings.minHoursBetween) {
      issues.push({
        code: 'yakin_mesaj',
        level: 'uyari',
        message: `Bu müşteriye ${hours < 1 ? 'az önce' : `${Math.round(hours)} saat önce`} mesaj gönderdiniz. Yeniden yazmadan önce bir gün beklemek iyi olabilir.`,
      })
    }
  }

  const { threats, promos, legal } = riskyLanguage(input.body)
  if (threats.length) {
    issues.push({
      code: 'tehdit',
      level: 'engel',
      message: `Metinde baskı olarak anlaşılabilecek ifade var: ${threats.join(', ')}. Göndermeden önce çıkarın.`,
    })
  }
  if (promos.length) {
    issues.push({ code: 'tanitim', level: 'engel', message: `Metinde tanıtım ifadesi var: ${promos.join(', ')}. Bu mesaj yalnız borcu hatırlatır; çıkarın.` })
  }
  if (legal && !threats.length) {
    issues.push({
      code: 'yasal_ifade',
      level: 'uyari',
      message: 'Metin yasal süreçten söz ediyor. Müşteriye baskı gibi gelebilir.',
    })
  }

  if (/(?<!\d)\d{11}(?!\d)/.test(input.body)) {
    issues.push({
      code: 'kvkk',
      level: 'uyari',
      message: 'Metinde T.C. kimlik numarasına benzeyen 11 haneli bir sayı var. KVKK gereği kişisel veri paylaşmayın.',
    })
  }

  const openDispute = input.disputes.find(
    (d) => d.status !== 'cozuldu' && d.customerId === input.customerId && (!d.invoiceId || input.invoiceIds.includes(d.invoiceId)),
  )
  if (openDispute) {
    issues.push({
      code: 'acik_itiraz',
      level: 'uyari',
      message: 'Bu müşterinin çözülmemiş bir itirazı var. Önce onu sonuçlandırın.',
    })
  }

  const today = toISODate(now)
  const pending = input.promises.find(
    (p) => p.customerId === input.customerId && p.status === 'bekliyor' && p.promisedDate >= today,
  )
  if (pending) {
    issues.push({
      code: 'bekleyen_soz',
      level: 'uyari',
      message: `Müşterinin ${formatDateTR(pending.promisedDate)} tarihli bekleyen ödeme sözü var. O tarihe kadar hatırlatma göndermemek önerilir.`,
    })
  }

  return issues
}

export const hasBlocking = (issues: ComplianceIssue[]) => issues.some((i) => i.level === 'engel')
