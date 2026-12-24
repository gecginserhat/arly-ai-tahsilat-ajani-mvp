/**
 * Kural tabanlı cevap okuma: söz, kısmi ödeme, itiraz, "ödedim" ya da belirsiz.
 * Sonuç yalnız öneridir; kullanıcı onaylamadan hiçbir şey kaydedilmez.
 *
 * Bütün kalıplar Türkçe harfsiz yazılır, metin de aynı biçime çevrilir. Böylece "yarın gönderirim",
 * "yarin gonderirim" ve "YARIN GÖNDERİRİM" aynı okunur. Çeviri uzunluğu korur; yerler asıl metne uyar.
 */
import type { DisputeReason, ISODate, ReplyClassification, ReplyLabel } from '../types'
import { addDays, addMonths, endOfMonth, nextBusinessDay, parseDate, startOfMonth, toISODate, TR_MONTHS, TR_WEEKDAYS } from './dates'
import type { Currency } from './importer'

const L = '\\p{L}'
/** Kelime başı; \b Türkçe harflerde yanlış çalışır */
const START = `(?<!${L})`
const END = `(?!${L})`

const FOLD: Record<string, string> = { ı: 'i', ğ: 'g', ü: 'u', ş: 's', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u', '’': "'", '‘': "'" }
const fold = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/[ığüşöçâîû’‘]/g, (c) => FOLD[c])
const word = (p: string, flags = 'u') => new RegExp(`${START}(?:${p})`, flags)
const blank = (s: string, from: number, to: number) => s.slice(0, from) + ' '.repeat(to - from) + s.slice(to)
const blankAll = (s: string, re: RegExp) => s.replace(re, (m) => ' '.repeat(m.length))

// ---------------------------------------------------------------- ödeme niyeti

const FUTURE = '(?:il)?(?:y?[aei]?c[ae]|[iu]r|[ae]r(?=i|(?!\\p{L}))|r(?=i|(?!\\p{L}))|iyor|uyor|y?[ae]bil|s[ae][mk]|y?[ae]li[mk]|y?[ae]yi[mz])'
/** Tek başına ödeme anlamı taşıyan gelecek fiiller */
const PAY = word([
  "ode(?:r(?!\\p{L})|ri[mz]|rler|nir|nece|yebil|nebil|se[mk]|yeyim|yelim)|oduyor|od[ei]y?[ei]?ce",
  `(?:yatir|gonder|aktar|kapat|yolla|at)${FUTURE}|yolluyor`,
  'halled(?:er|[ei]ce|iyor)|hallolur|hallolaca|tamamlari[mz]|tamamlayaca',
  "hesab\\p{L}* (?:ol|gec)", 'talimat\\p{L}* ver', 'odeme (?:plan|program|takvim)',
].join('|'))
/** "yaparız, veririm, çıkarırız" ancak ödemeden söz ediliyorsa sayılır */
const PAY_GENERIC = word(`(?:yap|ver|cikar|cik)${FUTURE}`)
const PAY_CONTEXT = word("ode|havale|eft|transfer|para|hesab|tl|lira|borc|\\d+ ?(?:tl|lira|bin)")
const PAID = word('odedi[kmg]|odendi(?!\\p{L}*\\s+mi)|yatirdi[kmg]|gonderdi[kmg]|yolladi[kmg]|attim|attik|(?:odeme|havale|eft|transfer)\\p{L}* (?:yapti[kmg]|etti[kmg]|yapildi|cikti)|dekont')
/** Olumsuz ödeme cümlesi: içindeki tarih söz değildir */
const NOT = [
  'ode(?:yeme\\p{L}|neme\\p{L}|meyece|nmeyece|meyiz|nmez|mez|medi|nmedi|miyor|yemiyor|nemiyor)\\p{L}*',
  `(?:yatir|gonder|aktar|kapat|yolla|at|yap|ver|cikar|cik|hallede)(?:il|n)?(?:y?[ae])?m(?:[ae](?:m${END}|z|yi[mz]|y[ae]c|d[i]|y[ae]bil)|iyor)\\p{L}*${END}(?!\\s+(?:lazim|gerek))`,
  `(?:mumkun|musait|uygun) degil\\p{L}*|imkan\\p{L}* yok|para(?:m|miz)? yok|durum\\p{L}* yok|sikisi[kg]\\p{L}*|nakit sikinti\\p{L}*|odeme\\p{L}* zor\\p{L}*`,
].join('|')
const VAGUE = word('bak(?:aca|ari)|ilgilenece|muhasebe\\p{L}* (?:ilet|soyle)|(?:donus|geri donus) yap|donece|donerim|haber ver|bilgi(?:m)? (?:ver|yok)|izinde|yurt ?disinda')

const PARTIAL = word('bir kism|kismi|kismen|taksit|parca parca|bolerek|ikiye bol')

const DISPUTE = word([
  'itiraz', 'eksik', 'hatali|hata var|yanlis', 'kalite|bozuk|kusurlu|hasarli|ezik|yirtik|deforme|kirik|defolu',
  'fiyat fark|anlastigimiz fiyat|fiyat(?:i|lar|lari)? (?:yanlis|farkli|yuksek)|iskonto', 'iade|geri gonder',
  'teslim (?:almadi|edilmedi|alinmadi)|gelmedi|ulasmadi', 'mukerrer|fazla fatura|kabul etmiyor',
].join('|'))
/** İtiraz kelimesi geçen ama itiraz olmayan kalıplar */
const NOT_DISPUTE = word("itiraz\\p{L}* yok|yanlis anla\\p{L}*|(?:isler|isler?imiz|piyasa\\p{L}*|durum\\p{L}*|moral\\p{L}*|ekonomi) (?:cok |biraz )?bozuk|(?:para|tahsilat|odeme|cek|maas)\\p{L}* (?:\\p{L}+ )?gelmedi|eksik (?:kalan|odeme)\\p{L}*", 'gu')
const REASONS: [DisputeReason, RegExp][] = [
  ['fatura_hatasi', word('fatura\\p{L}* (?:hatali|yanlis)|kdv|mukerrer|fazla fatura|yanlis kesil|unvan')],
  ['eksik_teslimat', word('eksik|teslim (?:almadi|edilmedi|alinmadi)|gelmedi|ulasmadi|adet')],
  ['kalite', word('kalite|bozuk|kusurlu|hasarli|ezik|yirtik|deforme|kirik|defolu|baski hata')],
  ['fiyat', word('fiyat|iskonto|zam|anlastigimiz')],
]
const ASKS = word('fatura\\p{L}* (?:kopya|suret|orneg|pdf)|ekstre|mutabakat|cari hesap|iban|hesap no|hesap numara|hangi fatura|ne kadar borc|bakiye\\p{L}* ne')
const CONDITION = /(?<!\p{L})\p{L}+(?:[iuae]r|m[ae]z)s[ae](?!\p{L})/u

// ---------------------------------------------------------------- tarih yakalama

/** Uzun adlar önce denensin: "pazartesi" "pazar"dan, "cumartesi" "cuma"dan önce */
const DAYS = TR_WEEKDAYS.map(fold)
const MONTHS = TR_MONTHS.map(fold)
const DAY_ALT = [...DAYS].sort((a, b) => b.length - a.length).join('|')
/** Gün adının alabileceği ekler; "Salih", "pazarlama" gün adı değildir */
const DAY_SUFFIX = `(?:'?(?:y?[ae]|d[ae]n?|s?in[ae]|s?i|yi|nin|leri|lari))?${END}(?!\\s+bey)`
const NEXT = 'gelecek|onumuzdeki|oteki|obur'

const NUMBER_WORDS: Record<string, number> = { bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10, onbes: 15, 'on bes': 15, yirmi: 20, otuz: 30 }
const NUMBER_ALT = Object.keys(NUMBER_WORDS).sort((a, b) => b.length - a.length).join('|')

function nextWeekday(today: ISODate, weekday: number, strictlyAfter = true): ISODate {
  let diff = (weekday - parseDate(today).getDay() + 7) % 7
  if (diff === 0 && strictlyAfter) diff = 7
  return addDays(today, diff)
}

/** Haftanın son iş günü (cuma). Hafta içinde bu haftanın cuması (cuma günü ise bugün); hafta sonunda gelecek cuma. */
export function lastBusinessDayOfWeek(today: ISODate): ISODate {
  return nextWeekday(today, 5, false)
}

/** Ayın günü; ay o kadar uzun değilse ayın son günü */
function dayInMonth(month: ISODate, day: number): ISODate {
  const last = endOfMonth(month)
  return day >= +last.slice(8) ? last : addDays(startOfMonth(month), day - 1)
}

function nextDateWithMonth(today: ISODate, day: number, month0: number, year?: number): ISODate | undefined {
  const t = parseDate(today)
  const make = (y: number) => {
    const d = new Date(y, month0, day)
    return d.getMonth() === month0 && day > 0 ? toISODate(d) : undefined
  }
  if (year) return make(year < 100 ? 2000 + year : year)
  const d = make(t.getFullYear())
  // 2 aydan daha eski kalıyorsa gelecek yıl kastediliyordur
  return d && d < addDays(today, -60) ? make(t.getFullYear() + 1) : d
}

interface Hit { index: number; length: number }
type DateHit = Hit & { date: ISODate }

/** Metindeki ileri tarihler, yazılış sırasıyla. Geçmiş tarih ve "… vadeli fatura" söz günü olamaz. */
function findDates(text: string, today: ISODate): DateHit[] {
  const all: DateHit[] = []
  const run = (pattern: string, fn: (m: RegExpMatchArray) => ISODate | undefined) => {
    for (const m of text.matchAll(word(pattern, 'gu'))) {
      const date = fn(m)
      if (date) all.push({ date, index: m.index!, length: m[0].length })
    }
  }
  const monthOf = (prefix?: string) => (prefix && prefix !== 'bu' ? addMonths(today, 1) : today)

  // 15.01.2027, 15/01/27, 15.01
  run(`(?<![\\d.,])(\\d{1,2})[./](\\d{1,2})(?:[./](\\d{4}|\\d{2}))?(?!\\d|[.,]\\d|\\s*(?:tl|lira|bin|milyon))`, (m) =>
    +m[2] >= 1 && +m[2] <= 12 ? nextDateWithMonth(today, +m[1], +m[2] - 1, m[3] ? +m[3] : undefined) : undefined)
  // 15 Ocak 2027, 3 şubatta
  run(`(?<!\\d)(\\d{1,2})\\s+(${MONTHS.join('|')})(?:\\s+(20\\d{2}))?\\p{L}*`, (m) => nextDateWithMonth(today, +m[1], MONTHS.indexOf(m[2]), m[3] ? +m[3] : undefined))
  // ocak sonunda, şubat başı, mart ortası
  run(`(${MONTHS.join('|')})(?:\\s+ayi\\p{L}*)?\\s+(bas|son|orta)[iu]?\\p{L}*`, (m) => {
    const first = nextDateWithMonth(today, 1, MONTHS.indexOf(m[1]))
    return first && (m[2] === 'son' ? endOfMonth(first) : m[2] === 'bas' ? nextBusinessDay(first) : dayInMonth(first, 15))
  })
  // ayın 15'inde, önümüzdeki ayın 5'ine kadar
  run(`(?:(${NEXT}|bu)\\s+)?ayin\\s+(\\d{1,2})(?!\\d)(?:\\s?'?\\p{L}*)?`, (m) => {
    if (+m[2] < 1 || +m[2] > 31) return undefined
    const d = dayInMonth(monthOf(m[1]), +m[2])
    return d < today && !m[1] ? dayInMonth(addMonths(today, 1), +m[2]) : d
  })
  // 15'inde, 15inde
  run(`(?<![\\d.,%])(\\d{1,2})'?(?:s?[iu]nd[ae]|s?[iu]n[ae])${END}|(?<![\\d.,%])(\\d{1,2})'[iu]${END}`, (m) => {
    const n = +(m[1] ?? m[2])
    if (n < 1 || n > 31) return undefined
    const d = dayInMonth(today, n)
    return d < today ? dayInMonth(addMonths(today, 1), n) : d
  })
  run(`(?:(${NEXT}|bu)\\s+)?ay(?:in)?\\s+son\\p{L}*`, (m) => endOfMonth(monthOf(m[1])))
  run(`(?:(?:${NEXT})\\s+)?ay(?:in)?\\s+bas\\p{L}*`, () => nextBusinessDay(startOfMonth(addMonths(today, 1))))
  run(`(?:bugun|bu gun|bu aksam|aksama|ogleden sonra|yarim saat|\\d+ saat (?:icinde|sonra))\\p{L}*`, () => today)
  run(`yarin\\p{L}*`, () => addDays(today, 1))
  run(`(?:yarin )?(?:obur gun|obur\\s?su gun|ertesi gun)\\p{L}*`, () => addDays(today, 2))
  // 3 gün içinde, iki hafta sonra, 10 güne
  run(`(\\d{1,2}|${NUMBER_ALT})\\s*(gun|hafta|ay)(?:y?[ae]${END}(?:\\s+kadar)?|\\s+(?:icinde|icerisinde|sonra)\\p{L}*)`, (m) => {
    const n = NUMBER_WORDS[m[1]] ?? +m[1]
    if (!n) return undefined
    return m[2] === 'ay' ? addMonths(today, n) : addDays(today, m[2] === 'hafta' ? n * 7 : n)
  })
  // haftaya cuma, önümüzdeki salı, cuma günü, perşembeye
  run(`(?:(haftaya|(?:onumuzdeki|gelecek|obur) hafta|onumuzdeki|gelecek|bu)\\s+)?(${DAY_ALT})${DAY_SUFFIX}(?:\\s+gun\\p{L}*)?`, (m) => {
    const weekday = DAYS.indexOf(m[2])
    const d = nextWeekday(today, weekday, m[1] !== 'bu')
    if (!m[1]?.includes('hafta')) return d
    // Bu haftanın o günü daha gelmediyse gelecek haftaya geçilir
    return d < nextWeekday(today, 1) ? addDays(d, 7) : d
  })
  run(`hafta basi\\p{L}*`, () => nextWeekday(today, 1))
  run(`hafta sonu\\p{L}*`, () => nextWeekday(today, 6, false))
  run(`(?:bu hafta(?: icinde| ici)?|hafta sonuna kadar|hafta bitmeden)${END}`, () => lastBusinessDayOfWeek(today))
  run(`haftaya bugun`, () => addDays(today, 7))
  run(`(?:haftaya|onumuzdeki hafta|gelecek hafta)${END}`, () => nextBusinessDay(addDays(today, 7)))

  // Üst üste binenlerden uzun olan kalır: "haftaya cuma", "haftaya"yı yutar
  const kept: DateHit[] = []
  for (const h of all.sort((a, b) => b.length - a.length)) {
    if (!kept.some((k) => h.index < k.index + k.length && k.index < h.index + h.length)) kept.push(h)
  }
  return kept
    .filter((h) => h.date >= today && !/^\p{L}*\s*(?:vade|tarihli|degil)/u.test(text.slice(h.index + h.length)))
    .sort((a, b) => a.index - b.index)
}

export function extractDate(original: string, today: ISODate): { date: ISODate; text: string } | undefined {
  const s = original.normalize('NFC')
  const [h] = findDates(fold(s), today)
  return h && { date: h.date, text: s.slice(h.index, h.index + h.length) }
}

// ---------------------------------------------------------------- tutar ve oran

/** "1.250.000,50" → 1250000.5 · "10,000" → 10000 · "1,5" → 1.5 */
const toNumber = (s: string) => Number(s.replace(/[.,](?=\d{3}(?!\d))/g, '').replace(',', '.'))
const UNITS: [Currency, string][] = [['USD', '\\$|usd|dolar'], ['EUR', '€|eur|avro'], ['GBP', '£|gbp|sterlin'], ['TRY', '₺|tl|try|lira']]
const UNIT = `(?:${UNITS.map(([, p]) => p).join('|')})\\p{L}*`
const NUM = '(?<![\\d.,/%#])(\\d{1,3}(?:[.,]\\d{3})+(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)'
const NOT_MONEY = `(?![\\d]|[.,/]\\d|\\s*(?:adet|koli|kg|kilo|no|nolu|numara|metre|ton|paket|palet|cuval|gun|saat)|\\s\\d)`
const TENS = 'on|yirmi|otuz|kirk|elli|altmis|yetmis|seksen|doksan'
const ONES = 'bir|iki|uc|dort|bes|alti|yedi|sekiz|dokuz'
const spoken = (s: string) => s.split(/\s+/).reduce((n, w) => {
  const ten = TENS.split('|').indexOf(w), one = ONES.split('|').indexOf(w)
  return w === 'yuz' ? Math.max(1, n) * 100 : n + (ten >= 0 ? (ten + 1) * 10 : one + 1)
}, 0)

type AmountHit = Hit & { amount: number; currency?: Currency }

function findAmount(text: string, bare: boolean): AmountHit | undefined {
  const unitOf = (s?: string): Currency | undefined => (s ? UNITS.find(([, p]) => new RegExp(`^(?:${p})`).test(s))?.[0] : undefined)
  const rules: [string, (m: RegExpExecArray) => number, number][] = [
    // 50 bin TL, 1,5 milyon, 15 bin 500 lira
    [`${NUM}\\s*(bin|milyon)(?!\\p{L}*di)(?:\\s+(\\d{3})(?!\\d))?\\s*(${UNIT})?`, (m) => toNumber(m[1]) * (m[2] === 'bin' ? 1e3 : 1e6) + (m[3] ? +m[3] : 0), 4],
    // on beş bin
    [`${START}((?:(?:${TENS}|${ONES}|yuz)\\s+)+)bin(?:\\s*(${UNIT}))?`, (m) => spoken(m[1].trim()) * 1e3, 2],
    [`${NUM}\\s*(${UNIT})`, (m) => toNumber(m[1]), 2],
    [`(\\$|€|£|₺)\\s*(\\d[\\d.,]*\\d|\\d)`, (m) => toNumber(m[2]), 1],
    // Birimsiz ama binlik ayraçlı: 125.000
    [`(?<![\\d.,/%#])(\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?)${NOT_MONEY}`, (m) => toNumber(m[1]), 9],
    // Birimsiz ve ayraçsız sayı ancak ödeme cümlesinde: "cuma 5000 atarım"
    ...(bare ? [[`(?<![\\d.,/%#\\p{L}-]|\\d\\s)((?!0|20[2-3]\\d(?!\\d))\\d{3,7})${NOT_MONEY}`, (m: RegExpExecArray) => +m[1], 9] as [string, (m: RegExpExecArray) => number, number]] : []),
  ]
  for (const [p, fn, unit] of rules) {
    const m = new RegExp(p, 'u').exec(text)
    const amount = m ? Math.round(fn(m) * 100) / 100 : 0
    if (m && amount > 0) return { amount, currency: unitOf(m[unit]), index: m.index, length: m[0].trimEnd().length }
  }
  return undefined
}

export function extractAmount(original: string): { amount: number; text: string; currency?: Currency } | undefined {
  const s = original.normalize('NFC')
  const h = findAmount(fold(s), false)
  return h && { amount: h.amount, currency: h.currency, text: s.slice(h.index, h.index + h.length) }
}

function findFraction(text: string): (Hit & { fraction: number }) | undefined {
  const rules: [RegExp, (m: RegExpExecArray) => number][] = [
    [/(?:%\s*(\d{1,3})|yuzde\s*(\d{1,3}))/u, (m) => +(m[1] ?? m[2]) / 100],
    [/(?<!\p{L})yari(?:si|m(?!\s*(?:saat|gun)))\p{L}*/u, () => 0.5],
    [/(?<!\p{L})ucte bir\p{L}*/u, () => 1 / 3],
    [/(?<!\p{L})ucte iki\p{L}*/u, () => 2 / 3],
    [/(?<!\p{L})ceyreg\p{L}*/u, () => 0.25],
  ]
  for (const [re, fn] of rules) {
    const m = re.exec(text)
    const fraction = m ? fn(m) : 0
    if (m && fraction > 0 && fraction <= 1) return { fraction, index: m.index, length: m[0].length }
  }
  return undefined
}

export function extractFraction(original: string): { fraction: number; text: string } | undefined {
  const s = original.normalize('NFC')
  const h = findFraction(fold(s))
  return h && { fraction: h.fraction, text: s.slice(h.index, h.index + h.length) }
}

// ---------------------------------------------------------------- sınıflandırma

export const DISPUTE_REASON_LABEL: Record<DisputeReason, string> = {
  fiyat: 'Fiyat',
  eksik_teslimat: 'Eksik teslimat',
  kalite: 'Bozuk ya da kalitesiz mal',
  fatura_hatasi: 'Fatura hatası',
  diger: 'Başka bir sebep',
}

export interface ParseContext {
  /** Cevabın geldiği gün; "yarın" buna göre hesaplanır */
  today: ISODate
  /** Müşterinin borcu, para birimine göre: "yarısı" gibi oranları tutara çevirmek için */
  open?: Partial<Record<Currency, number>>
}

/** Olumsuz ve geçmiş zamanlı cümleleri boşaltır; kalan metindeki tarih ve tutar söze aittir */
function usable(text: string): { rest: string; refused: boolean; paid: boolean } {
  const cuts = new RegExp(`[!?;\\n]|[.,](?!\\d)|\\s(?:ama|fakat|ancak|lakin|cunku)\\s|${START}(?:${NOT})`, 'gu')
  let rest = text, from = 0, refused = false, paid = false
  const close = (to: number, negative: boolean) => {
    const part = text.slice(from, to)
    const future = PAY.test(part) || PAY_GENERIC.test(part)
    const dekont = /dekont/.test(part)
    const past = PAID.test(part) || /\p{L}{2,}[dt][iu][km](?!\p{L})/u.test(part.replace(/artik/g, ''))
    if (negative) refused = true
    if (!negative && PAID.test(part)) paid = true
    if (negative || dekont || (past && !future)) rest = blank(rest, from, to)
    from = to
  }
  for (const m of text.matchAll(cuts)) close(m.index + m[0].length, word(NOT).test(m[0]))
  close(text.length, false)
  return { rest, refused, paid }
}

/** Ödeme fiili olmadan yalnız gün yazan kısa cevap: "Cuma inşallah abi" */
const FILLER = word("insallah|ins|abi|abla|hocam|tamam\\p{L}*|ok|olur|kadar|gibi|gunu|en gec|merhaba\\p{L}*|selam\\p{L}*|bey|hanim|efendim|diyelim|kismetse|saglikla|tesekkur\\p{L}*|iyi gunler|kolay gelsin", 'gu')

export function classifyReply(body: string, ctx: ParseContext): ReplyClassification {
  const original = body.normalize('NFC')
  const text = fold(original)
  const quote = (h: Hit) => original.slice(h.index, h.index + h.length).trim()
  // "gönderir misiniz" bizden istenen iştir, ödeme niyeti değildir
  const { rest, refused, paid } = usable(blankAll(text, /\p{L}+\s+m[iu]s[iu]n\p{L}*/gu))
  const dates = findDates(rest, ctx.today)
  const [date] = dates
  const pays = PAY.test(rest) || (PAY_GENERIC.test(blankAll(rest, /(?<!\p{L})(?:donus yap|haber ver|bilgi ver|siparis ver)\p{L}*/gu)) && PAY_CONTEXT.test(text))
  const vague = VAGUE.test(text)
  const bareDate = !!date && !/[\p{L}\d]/u.test(blankAll(dates.reduce((s, d) => blank(s, d.index, d.index + d.length), rest), FILLER))
  const promise = pays || (!!date && !vague && word('ode').test(rest)) || bareDate
  const disputed = blankAll(text, NOT_DISPUTE)

  const noDates = dates.reduce((s, d) => blank(s, d.index, d.index + d.length), rest)
  const amount = findAmount(noDates, promise)
  const fraction = findFraction(noDates)
  const open = ctx.open ?? {}
  const currency = amount?.currency ?? (open.TRY ? 'TRY' : (Object.keys(open)[0] as Currency | undefined))
  const total = currency && open[currency]
  const part = (fraction && fraction.fraction < 1) || PARTIAL.test(rest) || (amount && total && amount.amount < total * 0.9)

  let label: ReplyLabel = 'belirsiz'
  if (DISPUTE.test(disputed)) label = 'itiraz'
  else if (promise) label = part ? 'kismi_odeme' : 'odeme_sozu'
  else if (paid) label = 'odendi'

  const notes: string[] = []
  if (refused) notes.push(promise ? 'Bir cümlesinde ödeyemeyeceğini de yazmış.' : 'Ödeyemeyeceğini yazmış, ödeme günü vermemiş.')
  if (label === 'itiraz' && promise) notes.push('Hem itiraz hem ödeme sözü var gibi. Hangisi doğruysa onu seçin.')
  if (promise && paid) notes.push('Ödeme yaptığını da yazmış. Gelen ödemeyi ayrıca işaretleyin.')
  if (promise && new Set(dates.map((d) => d.date)).size > 1) notes.push('Birden çok gün yazmış, ilki alındı.')
  if (promise && CONDITION.test(rest)) notes.push('Sözünü bir şarta bağlamış olabilir.')
  if (ASKS.test(text)) notes.push('Sizden belge ya da bilgi istiyor olabilir.')

  return {
    label,
    extracted: {
      ...(promise && date && { date: date.date, dateText: quote(date) }),
      ...(promise && amount && { amount: amount.amount, amountText: quote(amount), currency }),
      ...(promise && !amount && fraction && total && { amount: Math.round(total * fraction.fraction * 100) / 100, amountText: quote(fraction), currency }),
      ...(label === 'itiraz' && { disputeReason: REASONS.find(([, re]) => re.test(disputed))?.[0] ?? 'diger' }),
    },
    notes,
  }
}
