/**
 * Kural tabanlı cevap okuma.
 * Müşteri mesajını sınıflandırır (ödeme sözü / itiraz / kısmi ödeme / bilgi isteği / belirsiz)
 * ve Türkçe tarih, tutar ve oran ifadelerini yakalar.
 */
import type { DisputeReason, ISODate, ReplyClassification, ReplyExtraction, ReplyLabel } from '../types'
import { addDays, endOfMonth, nextBusinessDay, parseDate, toISODate, TR_MONTHS, TR_WEEKDAYS } from './dates'
import { formatDateTR, formatTLPlain } from './text'

/** Türkçe harfler dahil "kelime başı" kontrolü */
const L = '\\p{L}'
const wordStart = `(?<!${L})`

interface Hit {
  text: string
  index: number
}

function findAll(text: string, pattern: string): Hit[] {
  const re = new RegExp(wordStart + pattern, 'giu')
  const hits: Hit[] = []
  for (const m of text.matchAll(re)) hits.push({ text: m[0], index: m.index ?? 0 })
  return hits
}

/** Küçük harfe çevirirken uzunluğu koru (tr-TR'de İ → i, I → ı) */
function lower(text: string): string {
  return text.toLocaleLowerCase('tr-TR')
}

// ---------------------------------------------------------------- anahtar kelimeler

const KEYWORDS: Record<Exclude<ReplyLabel, 'belirsiz'>, { pattern: string; weight: number }[]> = {
  odeme_sozu: [
    { pattern: `öde(?:yeceğ|yecek|necek|nir|riz|rim|me yapaca|me yapılaca|meyi yapaca|meyi yapılaca)${L}*`, weight: 2 },
    { pattern: `ödeme(?:nizi|yi)? (?:yapaca|gerçekleştirece|göndere|çıkara)${L}*`, weight: 2 },
    { pattern: `(?:havale|eft|transfer) (?:edece|yapaca|gönderece|edilece|yapılaca)${L}*`, weight: 2 },
    { pattern: `(?:yatıraca|yatırılaca|göndereceğ|gönderilece|çıkaraca)${L}*`, weight: 2 },
    { pattern: `talimat(?:ı|ını)? (?:verdi|verece|verildi|girdi|girildi)${L}*`, weight: 2 },
    { pattern: `ödeme (?:plan|program|liste|takvim)${L}*`, weight: 2 },
    { pattern: `(?:yapacağız|yaparız|gönderiyoruz|gönderebiliriz|göndeririz|ödenecek|ödenir|kapatırız|kapatacağız|hallederiz|halledeceğiz|yatırırız|hesabınıza geç${L}*)`, weight: 1 },
    { pattern: `(?:ödedik|ödendi|yatırdık|gönderdik|havale ettik|eft yaptık|dekont)${L}*`, weight: 2 },
    { pattern: `kapatac${L}*`, weight: 1 },
  ],
  kismi_odeme: [
    { pattern: `yarı(?:sı|sını|m)${L}*`, weight: 3 },
    { pattern: `bir kısm${L}*`, weight: 3 },
    { pattern: `kısmi${L}*|kısmen`, weight: 3 },
    { pattern: `kalan(?:ı|ını|ın)${L}*`, weight: 2 },
    { pattern: `şimdilik`, weight: 1 },
    { pattern: `taksit${L}*|parça parça|bölerek|ikiye böl${L}*`, weight: 3 },
    { pattern: `üçte bir${L}*|çeyreğ${L}*`, weight: 3 },
  ],
  itiraz: [
    { pattern: `itiraz${L}*`, weight: 4 },
    { pattern: `eksik${L}*`, weight: 3 },
    { pattern: `hatalı|hata var${L}*|yanlış${L}*`, weight: 3 },
    { pattern: `kalite${L}*|bozuk${L}*|kusurlu|hasarlı|ezik${L}*|yırtık${L}*|deforme`, weight: 3 },
    { pattern: `fiyat fark${L}*|anlaştığımız fiyat${L}*|fiyat(?:ı|lar)? (?:yanlış|farklı|yüksek)${L}*|iskonto${L}*`, weight: 3 },
    { pattern: `iade${L}*`, weight: 2 },
    { pattern: `(?:teslim (?:almadık|edilmedi|alınmadı)|gelmedi|ulaşmadı)${L}*`, weight: 3 },
    { pattern: `mükerrer|fazla fatura${L}*|kdv${L}*`, weight: 2 },
  ],
  bilgi_istegi: [
    { pattern: `fatura(?:nın)? (?:kopya|sureti|örneğ|pdf)${L}*`, weight: 3 },
    { pattern: `ekstre${L}*|mutabakat${L}*|cari hesap döküm${L}*`, weight: 3 },
    { pattern: `(?:gönderir|iletir|paylaşır|atar|yollar) mısınız`, weight: 2 },
    { pattern: `iban${L}*|hesap numara${L}*`, weight: 2 },
    { pattern: `hangi fatura${L}*|ne kadar borc${L}*|bakiye(?:miz)? (?:ne|nedir)${L}*`, weight: 2 },
  ],
}

/** Kaçamak, belirsiz cevaplar */
const VAGUE = `(?:bakacağız|bakarız|ilgileneceğiz|muhasebeye (?:ilet|söyle)${L}*|dönüş yapacağız|haber vereceğiz|müdür(?:ümüz)? (?:yok|izinde|yurtdışında)${L}*|bilgim yok|şu an (?:müsait|uygun) değil${L}*|nakit sıkıntı${L}*)`

const DISPUTE_REASON_PATTERNS: [DisputeReason, string][] = [
  ['fatura_hatasi', `fatura (?:hatalı|yanlış)${L}*|kdv${L}*|mükerrer|fazla fatura${L}*|yanlış kesil${L}*|unvan${L}*`],
  ['eksik_teslimat', `eksik${L}*|teslim (?:almadık|edilmedi|alınmadı)|gelmedi|ulaşmadı|adet${L}*`],
  ['kalite', `kalite${L}*|bozuk${L}*|kusurlu|hasarlı|ezik${L}*|yırtık${L}*|deforme|baskı hata${L}*`],
  ['fiyat', `fiyat${L}*|iskonto${L}*|zam${L}*|anlaştığımız${L}*`],
]

// ---------------------------------------------------------------- tarih yakalama

/** Uzun adlar önce denensin: "pazartesi" "pazar"dan, "cumartesi" "cuma"dan önce */
const WEEKDAY_ALT = [...TR_WEEKDAYS].sort((a, b) => b.length - a.length).join('|')

const NUMBER_WORDS: Record<string, number> = {
  bir: 1, iki: 2, üç: 3, dört: 4, beş: 5, altı: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10, onbeş: 15, 'on beş': 15,
}

function nextWeekday(today: ISODate, weekday: number, strictlyAfter = true): ISODate {
  const d = parseDate(today)
  let diff = (weekday - d.getDay() + 7) % 7
  if (diff === 0 && strictlyAfter) diff = 7
  return addDays(today, diff)
}

/** Haftanın son iş günü (cuma). Hafta içinde bu haftanın cuması (cuma günü ise bugün); hafta sonunda gelecek cuma. */
export function lastBusinessDayOfWeek(today: ISODate): ISODate {
  return nextWeekday(today, 5, false)
}

/** Ayın N'i: bugün veya sonrasına denk gelen ilk N */
function nextDayOfMonth(today: ISODate, day: number): ISODate {
  const t = parseDate(today)
  let d = new Date(t.getFullYear(), t.getMonth(), day)
  if (d < t) d = new Date(t.getFullYear(), t.getMonth() + 1, day)
  return toISODate(d)
}

function nextDateWithMonth(today: ISODate, day: number, month0: number, year?: number): ISODate {
  const t = parseDate(today)
  if (year) return toISODate(new Date(year < 100 ? 2000 + year : year, month0, day))
  let d = new Date(t.getFullYear(), month0, day)
  // 2 aydan daha eski kalıyorsa gelecek yıl kastediliyordur
  if (d.getTime() < t.getTime() - 60 * 86_400_000) d = new Date(t.getFullYear() + 1, month0, day)
  return toISODate(d)
}

interface DateHit {
  date: ISODate
  text: string
}

export function extractDate(original: string, today: ISODate): DateHit | undefined {
  const text = lower(original)
  const candidates: { index: number; hit: DateHit }[] = []
  const push = (m: RegExpMatchArray, date: ISODate) =>
    candidates.push({ index: m.index ?? 0, hit: { date, text: original.slice(m.index!, m.index! + m[0].length) } })

  const run = (pattern: string, fn: (m: RegExpMatchArray) => ISODate | undefined) => {
    for (const m of text.matchAll(new RegExp(wordStart + pattern, 'giu'))) {
      const d = fn(m)
      if (d) push(m, d)
    }
  }

  // 15.01.2027, 15/01/27, 15.01
  run(`(?<![\\d.,])(\\d{1,2})[./](\\d{1,2})(?:[./](\\d{2,4}))?(?!\\d|\\.\\d)`, (m) => {
    const day = +m[1], month = +m[2]
    if (day < 1 || day > 31 || month < 1 || month > 12) return undefined
    return nextDateWithMonth(today, day, month - 1, m[3] ? +m[3] : undefined)
  })
  // 15 Ocak, 3 şubatta
  run(`(\\d{1,2})\\s+(${TR_MONTHS.join('|')})${L}*`, (m) =>
    nextDateWithMonth(today, +m[1], TR_MONTHS.indexOf(m[2])),
  )
  // ayın 15'i, ayın 15'inde, ayın 5'ine kadar
  run(`ayın\\s+(\\d{1,2})(?:['’]?${L}*)?`, (m) => nextDayOfMonth(today, +m[1]))
  // 15'inde (tek başına)
  run(`(\\d{1,2})['’](?:inde|ında|unda|ünde|sinde|sında|i|ı|u|ü|ine|ına|una|üne)(?!${L})`, (m) => {
    const n = +m[1]
    return n >= 1 && n <= 31 ? nextDayOfMonth(today, n) : undefined
  })
  // ay sonu / ayın sonunda
  run(`(?:ay sonu|ayın sonu|ay sonun)${L}*`, () => endOfMonth(today))
  // ay başı / gelecek ay başında
  run(`(?:ay başı|ayın başı|ay başın|ayın başın)${L}*`, () => {
    const t = parseDate(today)
    return nextBusinessDay(toISODate(new Date(t.getFullYear(), t.getMonth() + 1, 1)))
  })
  // bugün, yarın, öbür gün
  run(`bugün${L}*`, () => today)
  run(`yarın${L}*`, () => addDays(today, 1))
  run(`(?:öbür gün|ertesi gün)${L}*`, () => addDays(today, 2))
  // "3 gün içinde", "iki gün sonra"
  run(`(\\d{1,2}|${Object.keys(NUMBER_WORDS).join('|')})\\s+gün\\s+(?:içinde|içerisinde|sonra)`, (m) => {
    const n = /\d/.test(m[1]) ? +m[1] : NUMBER_WORDS[m[1]]
    return n ? addDays(today, n) : undefined
  })
  // "haftaya cuma", "önümüzdeki salı", "cuma günü", "perşembeye"
  run(
    `(?:(haftaya|önümüzdeki hafta|gelecek hafta|önümüzdeki|gelecek|bu)\\s+)?(${WEEKDAY_ALT})(?:${L}*)?(?:\\s+günü)?`,
    (m) => {
      const word = m[2]
      // "pazar" kelimesi "pazarlama", "pazartesi" içinde geçebilir — tam kelimeyi kontrol et
      const full = m[0].split(/\s+/).pop()!
      if (word === 'pazar' && /^pazar(?:lama|tesi)/.test(full)) return undefined
      const weekday = TR_WEEKDAYS.indexOf(word)
      let d = nextWeekday(today, weekday)
      const prefix = m[1] ?? ''
      if (/hafta/.test(prefix)) {
        // gelecek haftanın o günü: bu haftadaki ilk eşleşme bu hafta içindeyse 7 gün ekle
        const daysUntilNextMonday = ((1 - parseDate(today).getDay() + 7) % 7) || 7
        if (parseDate(d).getTime() < parseDate(addDays(today, daysUntilNextMonday)).getTime()) d = addDays(d, 7)
      }
      return d
    },
  )
  // "bu hafta içinde", "hafta sonuna kadar" → haftanın son iş günü
  run(`(?:bu hafta(?: içinde| içi)?|hafta sonuna kadar|hafta bitmeden)`, () => lastBusinessDayOfWeek(today))
  // "haftaya", "önümüzdeki hafta" (gün belirtilmemiş) → 7 gün sonra iş günü
  run(`(?:haftaya|önümüzdeki hafta|gelecek hafta)(?!\\s+(?:${WEEKDAY_ALT}))`, () =>
    nextBusinessDay(addDays(today, 7)),
  )

  if (!candidates.length) return undefined
  // Daha uzun ve önce geçen ifadeyi tercih et (ör. "haftaya cuma" > "haftaya")
  candidates.sort((a, b) => b.hit.text.length - a.hit.text.length || a.index - b.index)
  return candidates[0].hit
}

// ---------------------------------------------------------------- tutar ve oran

/** "1.250.000,50" → 1250000.5 */
export function parseTRNumber(s: string): number {
  return Number(s.replace(/\./g, '').replace(',', '.'))
}

interface AmountHit {
  amount: number
  text: string
}

export function extractAmount(original: string): AmountHit | undefined {
  const text = lower(original)
  const patterns: [RegExp, (m: RegExpMatchArray) => number][] = [
    // 50 bin TL, 1,5 milyon
    [/(\d+(?:,\d+)?)\s*(bin|milyon)\s*(?:tl|₺|lira)?/giu, (m) => parseTRNumber(m[1]) * (m[2] === 'bin' ? 1_000 : 1_000_000)],
    // 125.000 TL, 125.000,50 ₺, 8500 TL
    [/(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)\s*(?:tl|₺|lira)(?!\p{L})/giu, (m) => parseTRNumber(m[1])],
    // binlik ayraçlı tek başına tutar: 125.000
    [/(?<![\d.])(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?)(?![\d.])/gu, (m) => parseTRNumber(m[1])],
  ]
  for (const [re, fn] of patterns) {
    const m = re.exec(text)
    if (m) {
      const amount = fn(m)
      if (amount > 0) return { amount, text: original.slice(m.index, m.index + m[0].length).trim() }
    }
  }
  return undefined
}

export function extractFraction(original: string): { fraction: number; text: string } | undefined {
  const text = lower(original)
  const rules: [RegExp, (m: RegExpMatchArray) => number][] = [
    [/(?:%\s*(\d{1,3})|yüzde\s*(\d{1,3}))/u, (m) => +(m[1] ?? m[2]) / 100],
    [/(?<!\p{L})yarı(?:sı|sını|m)\p{L}*/u, () => 0.5],
    [/(?<!\p{L})üçte bir\p{L}*/u, () => 1 / 3],
    [/(?<!\p{L})üçte iki\p{L}*/u, () => 2 / 3],
    [/(?<!\p{L})çeyreğ\p{L}*/u, () => 0.25],
  ]
  for (const [re, fn] of rules) {
    const m = re.exec(text)
    if (m) {
      const f = fn(m)
      if (f > 0 && f <= 1) return { fraction: f, text: original.slice(m.index!, m.index! + m[0].length) }
    }
  }
  return undefined
}

// ---------------------------------------------------------------- sınıflandırma

export const REPLY_LABEL: Record<ReplyLabel, string> = {
  odeme_sozu: 'Ödeme sözü',
  itiraz: 'İtiraz',
  kismi_odeme: 'Kısmi ödeme',
  bilgi_istegi: 'Bilgi isteği',
  belirsiz: 'Belirsiz',
}

export const DISPUTE_REASON_LABEL: Record<DisputeReason, string> = {
  fiyat: 'Fiyat',
  eksik_teslimat: 'Eksik teslimat',
  kalite: 'Kalite',
  fatura_hatasi: 'Fatura hatası',
}

export interface ParseContext {
  today: ISODate
  /** müşterinin açık bakiyesi — "yarısını" gibi oranları tutara çevirmek için */
  openAmount?: number
}

export function classifyReply(body: string, ctx: ParseContext): ReplyClassification {
  const text = lower(body)
  const scores: Record<ReplyLabel, number> = { odeme_sozu: 0, kismi_odeme: 0, itiraz: 0, bilgi_istegi: 0, belirsiz: 0 }
  const keywords: string[] = []

  for (const [label, list] of Object.entries(KEYWORDS) as [Exclude<ReplyLabel, 'belirsiz'>, typeof KEYWORDS.itiraz][]) {
    for (const { pattern, weight } of list) {
      const hits = findAll(text, pattern)
      if (hits.length) {
        scores[label] += weight
        for (const h of hits) keywords.push(body.slice(h.index, h.index + h.text.length))
      }
    }
  }
  const vagueHits = findAll(text, VAGUE)
  if (vagueHits.length) {
    scores.belirsiz += 3
    for (const h of vagueHits) keywords.push(body.slice(h.index, h.index + h.text.length))
  }
  if (text.includes('?')) scores.bilgi_istegi += 1

  const dateHit = extractDate(body, ctx.today)
  const amountHit = extractAmount(body)
  const fractionHit = extractFraction(body)

  // Kısmi ödeme ancak bir ödeme niyetiyle (ya da tutar/oran) birlikte anlamlıdır
  if (scores.kismi_odeme > 0 && (scores.odeme_sozu > 0 || fractionHit || amountHit)) scores.kismi_odeme += 2
  else scores.kismi_odeme = Math.min(scores.kismi_odeme, 1)
  // Tarih varsa ödeme sözü güçlenir; "ödeme" kelimesi + tarih de bir söz sayılır
  if (dateHit && scores.odeme_sozu > 0) scores.odeme_sozu += 1
  else if (dateHit && /(?<!\p{L})öde\p{L}*/u.test(text) && scores.itiraz === 0) scores.odeme_sozu += 2
  // Tutar, açık bakiyenin belirgin biçimde altındaysa kısmi ödemedir
  if (amountHit && ctx.openAmount && amountHit.amount < ctx.openAmount * 0.9 && scores.odeme_sozu > 0) scores.kismi_odeme += 2

  const priority: ReplyLabel[] = ['itiraz', 'kismi_odeme', 'odeme_sozu', 'bilgi_istegi', 'belirsiz']
  let label: ReplyLabel = 'belirsiz'
  let best = 0
  for (const l of priority) {
    if (scores[l] > best) {
      best = scores[l]
      label = l
    }
  }

  const extracted: ReplyExtraction = {}
  if (dateHit) Object.assign(extracted, { date: dateHit.date, dateText: dateHit.text })
  if (amountHit) Object.assign(extracted, { amount: amountHit.amount, amountText: amountHit.text })
  if (fractionHit) {
    extracted.fraction = fractionHit.fraction
    extracted.fractionText = fractionHit.text
    if (!amountHit && ctx.openAmount) extracted.amount = Math.round(ctx.openAmount * fractionHit.fraction * 100) / 100
  }
  if (label === 'itiraz') {
    for (const [reason, pattern] of DISPUTE_REASON_PATTERNS) {
      if (findAll(text, pattern).length) {
        extracted.disputeReason = reason
        break
      }
    }
  }
  if (dateHit) keywords.push(dateHit.text)
  if (amountHit) keywords.push(amountHit.text)
  if (fractionHit) keywords.push(fractionHit.text)

  // Güven: en iyi skorun ikinciye göre farkı + yakalanan yapılandırılmış bilgi
  const sorted = Object.values(scores).sort((a, b) => b - a)
  const margin = sorted[0] - sorted[1]
  let confidence = label === 'belirsiz' && best === 0 ? 0.35 : 0.5 + Math.min(0.3, margin * 0.07) + Math.min(0.15, best * 0.02)
  if ((label === 'odeme_sozu' || label === 'kismi_odeme') && dateHit) confidence += 0.07
  if (label === 'kismi_odeme' && (amountHit || fractionHit)) confidence += 0.05
  confidence = Math.round(Math.min(0.97, confidence) * 100) / 100

  return {
    label,
    confidence,
    extracted,
    keywords: [...new Set(keywords.filter(Boolean))],
    suggestedAction: suggestAction(label, extracted),
    engine: 'kural',
  }
}

export function suggestAction(label: ReplyLabel, x: ReplyExtraction): string {
  const date = x.date ? formatDateTR(x.date) : undefined
  const amount = x.amount ? formatTLPlain(x.amount) : undefined
  switch (label) {
    case 'odeme_sozu':
      return date
        ? `${date} tarihli ödeme sözü kaydet${amount ? ` (${amount})` : ''}; o güne kadar hatırlatmaları durdur.`
        : 'Ödeme sözü kaydet ve kesin tarih iste; ödeme yapıldıysa banka hareketlerinde kontrol et.'
    case 'kismi_odeme':
      return `Kısmi ödeme sözü kaydet${amount ? ` (${amount}` : ''}${amount && date ? `, ${date})` : amount ? ')' : date ? ` (${date})` : ''}; kalan tutar için ödeme planı iste.`
    case 'itiraz':
      return `İtiraz kaydı aç${x.disputeReason ? ` (${DISPUTE_REASON_LABEL[x.disputeReason].toLocaleLowerCase('tr-TR')})` : ''}, sorumluya ata ve bu fatura için hatırlatmaları durdur.`
    case 'bilgi_istegi':
      return 'İstenen belgeyi (fatura kopyası / ekstre / IBAN) içeren cevap taslağı hazırla.'
    case 'belirsiz':
      return 'Net bir taahhüt yok: 2 iş günü içinde telefonla ara ve kesin tarih iste.'
  }
}
