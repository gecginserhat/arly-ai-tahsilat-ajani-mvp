/**
 * Açık fatura listesini okuma: başlık bulma, sütun eşleme, tarih ve tutar çözme, satır denetimi.
 * Saf fonksiyonlar: tarayıcı ya da test ortamında aynı çalışır.
 */
import type { ISODate } from '../types'
import { addDays } from './dates'
import { round2 } from './invoices'
import { formatDateTR, normalizeTR } from './text'

/** Excel'den gelen sayı hücresi sayı olarak kalır; "1234.567" metni gibi yorumlanmaz */
export type Cell = string | number
export type Row = Cell[]
export type Currency = 'TRY' | 'USD' | 'EUR' | 'GBP'

export interface ImportField {
  key: string
  label: string
  /** Başlıkta aranan ifadeler */
  aliases: string[]
  /** Yalnız birebir eşleşince kabul edilenler (başka başlıkların içinde geçebilenler) */
  exact?: string[]
}

/** Sıra önemli: "Müşteri Telefonu" telefon alanına, "Ödenen Tutar" ödenen alanına gitsin */
export const IMPORT_FIELDS: ImportField[] = [
  { key: 'telefon', label: 'Telefon', aliases: ['cep telefonu', 'telefon', 'gsm', 'whatsapp'], exact: ['tel', 'cep', 'cep tel', 'tel no'] },
  { key: 'eposta', label: 'E-posta', aliases: ['e posta', 'eposta', 'e mail', 'email'], exact: ['mail'] },
  { key: 'cariKod', label: 'Cari kod', aliases: ['cari hesap kodu', 'cari kod', 'carikod', 'hesap kodu', 'musteri kodu', 'musteri no', 'firma kodu'] },
  { key: 'doviz', label: 'Para birimi', aliases: ['para birimi', 'doviz cinsi', 'doviz turu', 'doviz kodu', 'doviz tipi'], exact: ['doviz', 'kur cinsi', 'pb', 'currency'] },
  { key: 'vade', label: 'Vade', aliases: ['vade tarihi', 'son odeme tarihi', 'son odeme', 'vade', 'odeme tarihi'] },
  { key: 'faturaTarihi', label: 'Fatura tarihi', aliases: ['fatura tarihi', 'evrak tarihi', 'belge tarihi', 'duzenleme tarihi', 'tarih'] },
  { key: 'faturaNo', label: 'Fatura no', aliases: ['fatura no', 'fatura numarasi', 'fis no', 'belge no', 'evrak no'] },
  { key: 'kalan', label: 'Kalan tutar', aliases: ['kalan tutar', 'acik tutar', 'acik bakiye', 'kalan bakiye', 'kalan', 'odenmemis', 'bakiye'] },
  { key: 'odenen', label: 'Ödenen', aliases: ['odenen tutar', 'odenen', 'tahsil edilen', 'tahsilat'], exact: ['odeme', 'alacak'] },
  { key: 'tutar', label: 'Fatura tutarı', aliases: ['fatura tutari', 'genel toplam', 'toplam tutar', 'kdv dahil tutar', 'tutar', 'meblag', 'toplam'], exact: ['borc'] },
  { key: 'unvan', label: 'Müşteri adı', aliases: ['cari hesap unvani', 'cari unvan', 'cari isim', 'cari adi', 'musteri adi', 'firma adi', 'unvan', 'musteri', 'firma'], exact: ['cari', 'cari hesap', 'isim', 'ad soyad', 'adi soyadi'] },
]

export type ColumnMap = Record<string, number>

/** Devam etmek için eksik olan zorunlu alanlar; kalan yerine fatura tutarı da yeter */
export function missingFields(map: ColumnMap): string[] {
  const out: string[] = []
  if (map.unvan === undefined) out.push('Müşteri adı')
  if (map.vade === undefined) out.push('Vade')
  if (map.kalan === undefined && map.tutar === undefined) out.push('Kalan tutar')
  return out
}

/** Ayracı ilk satırlardan tahmin eder: ; (Türkçe Excel) , ya da sekme */
export function detectDelimiter(text: string): ';' | ',' | '\t' {
  const head = text.split(/\r?\n/).slice(0, 25).join('\n')
  const count = (c: string) => head.split(c).length - 1
  const scores: [';' | ',' | '\t', number][] = [[';', count(';')], ['\t', count('\t')], [',', count(',') * 0.6]]
  return scores.sort((a, b) => b[1] - a[1])[0][0]
}

/** RFC 4180 uyumlu basit CSV okuyucu: tırnaklı alanlar, kaçışlı tırnak, BOM */
/** keepBlank: boş satırlar da kalır; böylece satır numaraları dosyadakiyle aynı olur */
export function parseCSV(text: string, delimiter: string = detectDelimiter(text), keepBlank = false): string[][] {
  const src = text.replace(/^\ufeff/, '')
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"'
          i++
        } else quoted = false
      } else field += ch
    } else if (ch === '"' && field === '') quoted = true
    else if (ch === delimiter) {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(field)
      if (keepBlank || row.some((c) => c.trim() !== '')) rows.push(row.map((c) => c.trim()))
      row = []
      field = ''
    } else field += ch
  }
  row.push(field)
  if (row.some((c) => c.trim() !== '')) rows.push(row.map((c) => c.trim()))
  return rows
}

const headerKey = (h: string) => normalizeTR(h).replace(/[_.]/g, ' ').replace(/\s+/g, ' ').trim()

/** Başlıkları alanlara eşler: tam eşleşme önce, sonra içerme. Her başlık bir alana gider. */
export function autoMap(headers: Cell[]): ColumnMap {
  const map: ColumnMap = {}
  const used = new Set<number>()
  // "Tutar (TL)" → "tutar"
  const norm = headers.map((h) => headerKey(String(h)).replace(/ (tl|try|usd|eur|euro|gbp)$/, ''))
  for (const pass of ['exact', 'contains'] as const) {
    for (const f of IMPORT_FIELDS) {
      if (map[f.key] !== undefined) continue
      for (const alias of pass === 'exact' ? [...f.aliases, ...(f.exact ?? [])] : f.aliases) {
        const idx = norm.findIndex((h, i) => !used.has(i) && (pass === 'exact' ? h === alias : h.includes(alias)))
        if (idx !== -1) {
          map[f.key] = idx
          used.add(idx)
          break
        }
      }
    }
  }
  return map
}

const pad = (n: number) => String(n).padStart(2, '0')
const validDate = (y: number, m: number, d: number) => {
  const dt = new Date(y, m - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
}

const MONTHS = ['oca', 'sub', 'mar', 'nis', 'may', 'haz', 'tem', 'agu', 'eyl', 'eki', 'kas', 'ara']
export type DateOrder = 'gun-ay' | 'ay-gun'

/** "15.12.2026", "15-12-26", "2026/12/15", "15 Aralık 2026", "20261215", Excel seri no (46000) → yyyy-mm-dd */
export function parseTRDate(raw: Cell, order: DateOrder = 'gun-ay'): ISODate | null {
  const s = String(raw).trim()
  const build = (y: number, mo: number, d: number) => (validDate(y, mo, d) ? `${y}-${pad(mo)}-${pad(d)}` : null)
  const year = (v: string) => (v.length === 2 ? 2000 + +v : +v)
  let m = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?!\d)/) ?? s.match(/^(20\d{2})(\d{2})(\d{2})$/)
  if (m) return build(+m[1], +m[2], +m[3])
  m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})(?:\s|$)/)
  if (m) return order === 'ay-gun' ? build(year(m[3]), +m[1], +m[2]) : build(year(m[3]), +m[2], +m[1])
  m = normalizeTR(s).match(/^(\d{1,2}) ([a-z]{3})[a-z]* (\d{4}|\d{2})(?!\d)/)
  if (m && MONTHS.includes(m[2])) return build(year(m[3]), MONTHS.indexOf(m[2]) + 1, +m[1])
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    // Excel tarih seri numarası (1900 tabanlı); kesirli kısım saattir, atılır
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(+s) * 86_400_000)
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
  }
  return null
}

/** Sütunda 13 ve üstü "ay" varsa ve 13 ve üstü "gün" hiç yoksa tarihler ay/gün sırasıyla yazılmıştır */
export function detectDateOrder(values: Cell[]): DateOrder {
  let first = false, second = false
  for (const v of values) {
    const m = String(v).trim().match(/^(\d{1,2})[./-](\d{1,2})[./-]\d{2,4}/)
    if (m && +m[1] > 12) first = true
    if (m && +m[2] > 12) second = true
  }
  return second && !first ? 'ay-gun' : 'gun-ay'
}

/** "1.250.000,50", "1250000.50", "1,250,000.50", "₺ 1.250", "-500,00 TL", "500,00-" → sayı */
export function parseTRAmount(raw: Cell): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? round2(raw) : null
  let s = raw.replace(/\s|₺|TL|TRY/gi, '')
  if (!s) return null
  // "1.250.-" fiyat yazımıdır, eksi değildir; "1.250-" eksidir
  const neg = /^-|^\(.*\)$|\d-$/.test(s)
  s = s.replace(/^[(+-]+/, '').replace(/\)$/, '').replace(/[.,]?-$/, '')
  const lastComma = s.lastIndexOf(',')
  const lastDot = s.lastIndexOf('.')
  if (lastComma > -1 && lastDot > -1) {
    // Hangisi sondaysa ondalık ayracıdır
    s = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  } else if (lastComma > -1) {
    s = /^[1-9]\d{0,2}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.')
  } else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '')
  if (!/^\d+(\.\d+)?$/.test(s)) return null
  const n = round2(parseFloat(s))
  return neg ? -n : n
}

const CURRENCY_PATTERNS: [Currency, RegExp][] = [
  ['USD', /US\s?\$|\$|\bUSD\b|\bdolar\b/i],
  ['EUR', /€|\bEURO?\b|\bavro\b/i],
  ['GBP', /£|\bGBP\b|\bsterlin\b/i],
  ['TRY', /₺|\b(TL|TRY|YTL)\b|türk lirası/i],
]

/** Metindeki para birimi: "USD", "€", "Türk Lirası". Yoksa undefined */
export function findCurrency(text: string): Currency | undefined {
  // "1.250USD" gibi bitişik yazımda sözcük sınırı oluşsun
  const spaced = text.replace(/(\d)(\p{L})/gu, '$1 $2').replace(/(\p{L})(\d)/gu, '$1 $2')
  return CURRENCY_PATTERNS.find(([, re]) => re.test(spaced))?.[0]
}

/** Tutarı para birimiyle okur. "(A)" alacak bakiyesidir, eksi sayılır; "(B)" borçtur. */
export function parseMoney(raw: Cell): { amount: number; currency?: Currency } | null {
  if (typeof raw === 'number') {
    const amount = parseTRAmount(raw)
    return amount === null ? null : { amount }
  }
  const currency = findCurrency(raw)
  let s = raw.replace(/US\s?\$|[$€£₺]|USD|EURO?|GBP|YTL|TRY|TL|dolar|avro|sterlin|türk lirası/gi, '').trim()
  const side = s.match(/\(?\s*([AB])\s*\)?$/i)
  if (side) s = s.slice(0, side.index).trim()
  const amount = parseTRAmount(s)
  if (amount === null) return null
  return { amount: side?.[1].toUpperCase() === 'A' ? -Math.abs(amount) : amount, currency }
}

const text = (c: Cell | undefined) => (c === undefined || c === null ? '' : String(c).trim())
/** Excel tarihi ve sayısı kullanıcıya dosyada gördüğü gibi yazılır */
const forDisplay = (c: Cell) => typeof c === 'number' ? c.toLocaleString('tr-TR') : /^\d{4}-\d{2}-\d{2}$/.test(c) ? formatDateTR(c) : c
const isBlank = (r: Row) => r.every((c) => text(c) === '')

/** Başlık satırının sırası; başlık yoksa -1. Üstteki firma adı ve rapor tarihi satırlarını geçer. */
export function findHeaderRow(rows: Row[]): number {
  let best = -1
  let bestScore = 1
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const r = rows[i]
    if (r.some((c) => typeof c === 'number' || (text(c) !== '' && (parseTRDate(c) || parseMoney(c))))) continue
    const score = Object.keys(autoMap(r)).length
    if (score > bestScore) {
      best = i
      bestScore = score
    }
  }
  return best
}

const PHONE = /^(\+?90|0)?\s*\(?5\d{2}\)?[\s-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}$/

/** Başlıksız dosyada sütunları içeriklerinden tahmin eder. Ayırt edilemeyeni boş bırakır, kullanıcı seçer. */
export function guessMap(rows: Row[]): ColumnMap {
  const map: ColumnMap = {}
  const sample = rows.filter((r) => !isBlank(r)).slice(0, 200)
  const width = Math.max(0, ...sample.map((r) => r.length))
  const dates: { col: number; avg: number }[] = []
  const money: { col: number; values: (number | undefined)[] }[] = []
  const names: { col: number; letters: number }[] = []
  for (let c = 0; c < width; c++) {
    const all = sample.map((r) => r[c]).filter((v) => text(v) !== '')
    if (!all.length) continue
    const mostly = (test: (v: Cell) => boolean) => all.filter(test).length >= all.length * 0.7
    // Beş haneli çıplak sayı tarih de olabilir tutar da; yalnız ayraçlı ya da ISO yazım tarih sayılır
    const isDate = (v: Cell) => typeof v === 'string' && !/^\d+([.,]\d+)?$/.test(v) && (parseTRDate(v) ?? parseTRDate(v, 'ay-gun')) !== null
    if (mostly((v) => PHONE.test(text(v)))) map.telefon ??= c
    else if (mostly((v) => /^\S+@\S+\.\S+$/.test(text(v)))) map.eposta ??= c
    else if (mostly(isDate)) {
      const order = detectDateOrder(all)
      const ts = all.map((v) => parseTRDate(v, order)).filter((d) => d !== null).map((d) => Date.parse(d))
      dates.push({ col: c, avg: ts.reduce((s, x) => s + x, 0) / ts.length })
    } else if (mostly((v) => /^(TL|TRY|USD|EUR|EURO|GBP|₺|\$|€|£)$/i.test(text(v)))) map.doviz ??= c
    else if (mostly((v) => /^\d{3}[. ]\d{2}([. ]\d+)?$/.test(text(v)) && typeof v === 'string')) map.cariKod ??= c
    else if (mostly((v) => parseMoney(v) !== null)) {
      const values = sample.map((r) => (text(r[c]) === '' ? undefined : parseMoney(r[c])?.amount))
      const nums = values.filter((v) => v !== undefined)
      const counter = nums.length > 1 && nums.every((v, i) => i === 0 || v === nums[i - 1] + 1)
      if (!counter) money.push({ col: c, values })
    } else if (mostly((v) => /\d{2,}/.test(text(v)) && !/\s/.test(text(v)))) map.faturaNo ??= c
    else names.push({ col: c, letters: all.reduce<number>((s, v) => s + text(v).length, 0) / all.length })
  }
  names.sort((a, b) => b.letters - a.letters)
  if (names[0]) map.unvan = names[0].col
  dates.sort((a, b) => b.avg - a.avg)
  if (dates[0]) map.vade = dates[0].col
  if (dates[1]) map.faturaTarihi = dates[1].col
  if (money.length === 1) map.kalan = money[0].col
  else if (money.length === 3) {
    const [a, b, k] = money
    if (a.values.every((v, i) => Math.abs((v ?? 0) - (b.values[i] ?? 0) - (k.values[i] ?? 0)) < 0.02)) Object.assign(map, { tutar: a.col, odenen: b.col, kalan: k.col })
  }
  return map
}

/** Dosyayı açınca ilk öneri: başlık varsa başlıktan, yoksa içerikten */
export function prepare(rows: Row[]): { headerRow: number; map: ColumnMap } {
  const headerRow = findHeaderRow(rows)
  return { headerRow, map: headerRow >= 0 ? autoMap(rows[headerRow]) : guessMap(rows) }
}

export type RowKind = 'hazir' | 'hatali' | 'kapali' | 'toplam' | 'baslik'

export interface ImportRow {
  /** Dosyadaki satır numarası */
  line: number
  kind: RowKind
  errors: string[]
  warnings: string[]
  /** Satırın dosyadaki hâli (kullanıcıya göstermek için) */
  raw: string
  name: string
  code: string
  no: string
  phone: string
  email: string
  issueDate: ISODate | ''
  dueDate: ISODate | ''
  currency: Currency
  /** Okunabildiyse kalan tutar; satır hatalı olsa bile toplam denetimi için tutulur */
  remaining?: number
  /** Bu satır, dosyadaki önceki bir satırın aynısı */
  duplicateOf?: number
  /** Toplam satırında "genel toplam" yazıyor */
  grand?: boolean
}

export interface ReadOptions {
  headerRow: number
  today: ISODate
}

const TOTAL_LABEL = /(^|\s)(toplam|toplami|toplamlar|yekun|total)( (tutar|bakiye|borc|kalan|tl|try|usd|eur))?$/
const GRAND_LABEL = /^(genel|dip|liste) (toplam|toplami|yekun)|^(toplam|yekun|total)( (tutar|bakiye|borc|kalan|tl|try|usd|eur))?$|^grand total/

/** Satırları çözer ve denetler. Hiçbir satır sessizce atlanmaz: her dolu satırın bir türü ve gerekçesi olur. */
export function validateRows(rows: Row[], map: ColumnMap, opts: ReadOptions): ImportRow[] {
  const start = opts.headerRow + 1
  const header = opts.headerRow >= 0 ? rows[opts.headerRow] : undefined
  const headerText = header?.map(text).join('|')
  const body = rows.slice(start)
  const col = (key: string) => body.map((r) => r[map[key]]).filter((v) => text(v) !== '')
  const dueOrder = map.vade === undefined ? 'gun-ay' : detectDateOrder(col('vade'))
  const issueOrder = map.faturaTarihi === undefined ? 'gun-ay' : detectDateOrder(col('faturaTarihi'))
  const width = header ? header.reduce<number>((w, c, i) => (text(c) !== '' ? i + 1 : w), 0) : Infinity
  const amountHeaderCurrency = (key: string) => (header && map[key] !== undefined ? findCurrency(text(header[map[key]])) : undefined)
  const seen = new Map<string, number>()
  const running = new Map<Currency, number>()
  const out: ImportRow[] = []

  body.forEach((r, idx) => {
    if (isBlank(r)) return
    const get = (key: string): Cell => (map[key] === undefined ? '' : (r[map[key]] ?? ''))
    const row: ImportRow = {
      line: start + idx + 1, kind: 'hazir', errors: [], warnings: [], raw: r.map(forDisplay).filter(Boolean).join(' · '),
      name: text(get('unvan')).replace(/\s+/g, ' '), code: text(get('cariKod')), no: text(get('faturaNo')),
      phone: text(get('telefon')), email: text(get('eposta')), issueDate: '', dueDate: '', currency: 'TRY',
    }
    out.push(row)
    if (header && r.map(text).join('|') === headerText) {
      row.kind = 'baslik'
      return
    }

    // ---- tutar ve para birimi
    const money = (key: string, label: string) => {
      const v = get(key)
      if (text(v) === '') return undefined
      const m = parseMoney(v)
      if (!m) row.errors.push(`${label} okunamadı: "${text(v)}"`)
      else if (typeof v === 'string' && /^\d{1,3},\d{3}$/.test(v.trim())) row.warnings.push(`"${v.trim()}" tutarı ${m.amount.toLocaleString('tr-TR')} olarak okundu, kontrol edin`)
      return m ?? null
    }
    const kalan = money('kalan', 'Kalan tutar')
    const tutar = money('tutar', 'Fatura tutarı')
    const odenen = money('odenen', 'Ödenen')
    let source: 'kalan' | 'tutar' | undefined
    if (kalan) {
      row.remaining = kalan.amount
      source = 'kalan'
      if (tutar && odenen && Math.abs(tutar.amount - odenen.amount - kalan.amount) > 0.011)
        row.warnings.push('Fatura tutarından ödenen çıkınca dosyadaki kalanı vermiyor; dosyadaki kalan alındı')
    } else if (kalan === undefined && tutar && odenen !== null) {
      row.remaining = round2(tutar.amount - (odenen?.amount ?? 0))
      source = 'tutar'
    }
    const picked = source === 'kalan' ? kalan : tutar
    const colCurrency = text(get('doviz'))
    const listed = colCurrency ? findCurrency(colCurrency) : undefined
    if (colCurrency && !listed) row.errors.push(`Para birimi tanınmadı: "${colCurrency}"`)
    if (listed && picked?.currency && listed !== picked.currency) row.errors.push(`Para birimi çelişiyor: tutarda ${picked.currency}, sütunda ${listed}`)
    row.currency = picked?.currency ?? (source && amountHeaderCurrency(source)) ?? listed ?? 'TRY'

    // ---- toplam satırı: vadesi olmayan ve "toplam" yazan ya da adsız ve o ana kadarki toplama eşit satır
    if (text(get('vade')) === '') {
      const labels = r.filter((c) => typeof c === 'string' && /\p{L}/u.test(c)).map((c) => normalizeTR(String(c)))
      const label = labels.find((l) => TOTAL_LABEL.test(l) || GRAND_LABEL.test(l))
      const bareSum = !row.name && !row.no && row.remaining !== undefined && Math.abs(row.remaining - (running.get(row.currency) ?? NaN)) < 0.011
      if (label !== undefined || bareSum) {
        row.kind = 'toplam'
        row.errors = []
        row.warnings = []
        row.grand = bareSum || GRAND_LABEL.test(label ?? '')
        return
      }
    }

    // ---- zorunlu alanlar
    if (!row.name) row.errors.push('Müşteri adı boş')
    const due = get('vade')
    if (text(due) === '') row.errors.push('Vade boş')
    else {
      const d = parseTRDate(due, dueOrder)
      if (d) row.dueDate = d
      else row.errors.push(`Vade okunamadı: "${text(due)}"`)
    }
    if (kalan === undefined && tutar === undefined) row.errors.push('Kalan tutar boş')
    if (r.slice(width).some((c) => text(c) !== '')) row.errors.push('Satırda başlıktan fazla sütun var; tutardaki virgül satırı bölmüş olabilir')

    const issue = get('faturaTarihi')
    if (text(issue) !== '') {
      const d = parseTRDate(issue, issueOrder)
      if (d) row.issueDate = d
      else row.warnings.push(`Fatura tarihi okunamadı: "${text(issue)}"`)
    }
    if (row.dueDate && row.issueDate && row.dueDate < row.issueDate) row.warnings.push('Vade, fatura tarihinden önce görünüyor')
    if (row.dueDate && (row.dueDate < addDays(opts.today, -3650) || row.dueDate > addDays(opts.today, 1095))) row.warnings.push('Vade bugüne çok uzak, yılı kontrol edin')

    if (row.remaining !== undefined) {
      running.set(row.currency, round2((running.get(row.currency) ?? 0) + row.remaining))
      if (row.remaining < 0) row.errors.push('Kalan tutar eksi: iade, alacak ya da fazla ödeme olabilir')
    }
    if (row.errors.length) {
      row.kind = 'hatali'
      return
    }
    if (row.remaining === 0) {
      row.kind = 'kapali'
      return
    }
    // Aynı fatura no farklı vadeyle gelebilir (taksit); yalnız birebir aynı satır tekrar sayılır
    const key = [normalizeTR(row.name), row.code, row.no, row.dueDate, row.remaining, row.currency].join('|')
    const first = seen.get(key)
    if (first === undefined) seen.set(key, row.line)
    else row.duplicateOf = first
  })
  return out
}

/** Listeye alınacak satırlar. Tekrar eden satır, kullanıcı "ayrı fatura" demedikçe alınmaz. */
export const acceptedRows = (rows: ImportRow[], keepDuplicates: ReadonlySet<number> = new Set()) =>
  rows.filter((r) => r.kind === 'hazir' && (r.duplicateOf === undefined || keepDuplicates.has(r.line)))

export interface CurrencyCheck {
  currency: Currency
  /** Dosyadaki toplam satırında yazan */
  declared?: number
  /** Dosyadaki okunabilen bütün tutarların toplamı */
  inFile: number
  /** Listeye alınacak toplam */
  accepted: number
}

export interface TotalsCheck {
  currencies: CurrencyCheck[]
  /** Tutarı hiç okunamayan satırlar; toplamı bilinemez */
  unreadable: number[]
  warnings: string[]
}

/** Dosyadaki toplam, satırların toplamı ve ekrana girecek toplam birbirini tutuyor mu? */
export function checkTotals(rows: ImportRow[], accepted: ImportRow[]): TotalsCheck {
  const data = rows.filter((r) => r.kind === 'hazir' || r.kind === 'hatali' || r.kind === 'kapali')
  const sum = (list: ImportRow[], c?: Currency) => round2(list.reduce((s, r) => (!c || r.currency === c ? s + (r.remaining ?? 0) : s), 0))
  const order: Currency[] = ['TRY', 'USD', 'EUR', 'GBP']
  const present = order.filter((c) => data.some((r) => r.currency === c))
  const fmt = (n: number, c: Currency) => `${n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${c === 'TRY' ? 'TL' : c}`
  const unreadable = data.filter((r) => r.remaining === undefined).map((r) => r.line)
  const warnings: string[] = []
  const totals = rows.filter((r) => r.kind === 'toplam' && r.remaining !== undefined)
  const near = (a: number, b: number) => Math.abs(a - b) < 0.011

  const currencies = present.map((currency): CurrencyCheck => {
    const own = totals.filter((t) => t.currency === currency)
    const grand = own.filter((t) => t.grand)
    const declared = grand.length ? grand[grand.length - 1].remaining : own.length ? sum(own) : undefined
    const check = { currency, declared, inFile: sum(data, currency), accepted: sum(accepted, currency) }
    if (declared !== undefined && !near(declared, check.inFile)) {
      if (present.length > 1 && near(declared, sum(data))) {
        warnings.push(`Dosyadaki toplam satırı farklı para birimlerini birlikte toplamış (${fmt(declared, currency)}). Burada her para birimi ayrı toplandı.`)
        check.declared = undefined
      } else warnings.push(`Dosyadaki toplam satırında ${fmt(declared, currency)} yazıyor, satırların toplamı ${fmt(check.inFile, currency)}. Fark ${fmt(Math.abs(declared - check.inFile), currency)}.`)
    }
    if (!near(check.inFile, check.accepted))
      warnings.push(`Dosyadaki satırların toplamı ${fmt(check.inFile, currency)}, listeye girecek toplam ${fmt(check.accepted, currency)}. Fark, alınmayan satırlardan geliyor.`)
    return check
  })
  if (unreadable.length) warnings.push(`${unreadable.length} satırın tutarı okunamadı ve hiçbir toplama girmedi (satır ${unreadable.join(', ')}).`)
  return { currencies, unreadable, warnings }
}
