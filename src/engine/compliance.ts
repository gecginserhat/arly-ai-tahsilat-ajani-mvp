/**
 * Uyum kontrolü: mesaj onaylanmadan önce gösterilecek uyarılar.
 * Mesai saati, hafta sonu, sıklık sınırı, tehditkâr ifade, kişisel veri, açık itiraz ve bekleyen söz.
 */
import type { Channel, Dispute, ISODateTime, Message, PaymentPromise, Settings } from '../types'
import { addDays, isWeekend, nextBusinessDay, toISODate } from './dates'
import { formatDateTR } from './text'

export type ComplianceLevel = 'engel' | 'uyari' | 'bilgi'

export interface ComplianceIssue {
  code: string
  level: ComplianceLevel
  message: string
  /** Engel zamanla kalkıyorsa (ör. sıklık sınırı), gönderimin mümkün olduğu ilk an */
  until?: Date
}

/** Tehditkâr / baskı içeren ifadeler (yasal olarak riskli, itibar zedeleyici) */
const THREAT_PATTERNS: [RegExp, string][] = [
  [/\b(icra|haciz|hacz)\p{L}*/iu, 'icra/haciz'],
  [/mahkeme\p{L}*/iu, 'mahkeme'],
  [/avukat\p{L}*/iu, 'avukat'],
  [/kara ?liste\p{L}*/iu, 'kara liste'],
  [/sonuçlarına katlan\p{L}*/iu, 'sonuçlarına katlanma'],
  [/(rezil|teşhir|ifşa)\p{L}*/iu, 'teşhir/ifşa'],
  [/(ailenize|ailene|işyerinize gel|kapınıza gel)\p{L}*/iu, 'kişisel baskı'],
  [/son (uyarı|kez)\p{L}*/iu, 'son uyarı'],
]

const LEGAL_PATTERNS = /(yasal (yol|süreç|takip)|hukuki (süreç|işlem))\p{L}*/iu

/** Metindeki baskı/tehdit ifadeleri (onayı engeller) ve yasal süreç ifadesi (uyarı) */
export function riskyLanguage(body: string): { threats: string[]; legal: boolean } {
  return { threats: THREAT_PATTERNS.filter(([re]) => re.test(body)).map(([, label]) => label), legal: LEGAL_PATTERNS.test(body) }
}

export interface ComplianceInput {
  body: string
  channel: Channel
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
      message: `Gönderim saatleri (${settings.sendWindowStart}–${settings.sendWindowEnd}${settings.weekdaysOnly ? ', hafta içi' : ''}) dışındasınız. Onaylarsanız mesaj ${formatDateTR(toISODate(slot))} ${settings.sendWindowStart} için planlanır.`,
    })
  }

  const outgoing = input.messages
    .filter((m) => m.customerId === input.customerId && m.direction === 'giden' && m.channel !== 'phone')
    .sort((a, b) => (a.at < b.at ? 1 : -1))
  const weekAgo = now.getTime() - 7 * 86_400_000
  const lastWeek = outgoing.filter((m) => new Date(m.at).getTime() >= weekAgo).length
  if (lastWeek >= settings.maxMessagesPerWeek) {
    // Pencereden ilk çıkacak mesajın 7 gün sonrası → sınır açılır; ardından ilk uygun gönderim saati
    const inWindow = outgoing.filter((m) => new Date(m.at).getTime() >= weekAgo).reverse()
    const release = new Date(new Date(inWindow[lastWeek - settings.maxMessagesPerWeek].at).getTime() + 7 * 86_400_000)
    const until = nextSendSlot(release, settings) ?? release
    issues.push({
      code: 'siklik',
      level: 'engel',
      message: `Bu müşteriye son 7 günde ${lastWeek} mesaj gönderildi (sınır: ${settings.maxMessagesPerWeek}). Şimdi gönderilemez; ${formatDateTR(toISODate(until))} itibarıyla planlanabilir.`,
      until,
    })
  } else if (outgoing[0]) {
    const hours = (now.getTime() - new Date(outgoing[0].at).getTime()) / 3_600_000
    if (hours < settings.minHoursBetween) {
      issues.push({
        code: 'yakin_mesaj',
        level: 'uyari',
        message: `Son mesaj ${Math.max(1, Math.round(hours))} saat önce gönderildi; iki mesaj arasında en az ${settings.minHoursBetween} saat olması önerilir.`,
      })
    }
  }

  const { threats, legal } = riskyLanguage(input.body)
  if (threats.length) {
    issues.push({
      code: 'tehdit',
      level: 'engel',
      message: `Tehditkâr veya baskı içeren ifade: ${threats.join(', ')}. Tahsilat mesajlarında bu tür ifadeler kullanılmamalı.`,
    })
  } else if (legal) {
    issues.push({
      code: 'yasal_ifade',
      level: 'uyari',
      message: 'Metin yasal süreçten söz ediyor. Bu tür bir yazı finans müdürünün onayıyla gönderilmeli.',
    })
  }

  if (/(?<!\d)\d{11}(?!\d)/.test(input.body)) {
    issues.push({
      code: 'kvkk',
      level: 'uyari',
      message: 'Metinde T.C. kimlik numarasına benzeyen 11 haneli bir sayı var. KVKK gereği kişisel veri paylaşmayın.',
    })
  }

  if (input.channel === 'sms' && input.body.length > 160) {
    issues.push({
      code: 'sms_uzun',
      level: 'bilgi',
      message: `SMS ${input.body.length} karakter; ${Math.ceil(input.body.length / 153)} parça olarak gönderilir.`,
    })
  }

  const openDispute = input.disputes.find(
    (d) => d.status !== 'cozuldu' && input.invoiceIds.includes(d.invoiceId),
  )
  if (openDispute) {
    issues.push({
      code: 'acik_itiraz',
      level: 'uyari',
      message: 'Bu faturada çözülmemiş bir itiraz var. İtiraz sonuçlanmadan hatırlatma göndermek ilişkiyi zedeleyebilir.',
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
/** Metin düzeltilmeden aşılamayan engel var mı? (zamanla kalkan engeller hariç) */
export const hasHardBlock = (issues: ComplianceIssue[]) => issues.some((i) => i.level === 'engel' && !i.until)
/** Zamanla kalkan engellerin en geç bitişi */
export const blockedUntil = (issues: ComplianceIssue[]): Date | undefined =>
  issues.filter((i) => i.level === 'engel' && i.until).map((i) => i.until!).sort((a, b) => b.getTime() - a.getTime())[0]

export type { ISODateTime }
