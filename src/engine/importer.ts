/**
 * ERP dışa aktarımlarını (Logo / Mikro / Netsis benzeri CSV) okuma, sütun eşleştirme ve doğrulama.
 * Saf fonksiyonlar: tarayıcı ya da test ortamında aynı çalışır.
 */
import type { ISODate } from '../types'
import { normalizeTR } from './text'

export type ImportKind = 'fatura' | 'banka'

export interface ImportField {
  key: string
  label: string
  required: boolean
  /** Otomatik eşleştirme için başlıkta aranan ifadeler (normalize edilmiş) */
  aliases: string[]
}

export const IMPORT_FIELDS: Record<ImportKind, ImportField[]> = {
  fatura: [
    { key: 'cariKod', label: 'Cari kod', required: true, aliases: ['cari hesap kodu', 'cari kod', 'cari_kod', 'carikod', 'hesap kodu', 'musteri kodu'] },
    { key: 'unvan', label: 'Cari unvan', required: true, aliases: ['cari hesap unvani', 'cari unvan', 'cari_unvan', 'cari isim', 'cari_isim', 'unvan', 'musteri adi', 'musteri'] },
    { key: 'faturaNo', label: 'Fatura no', required: true, aliases: ['fatura no', 'fatura numarasi', 'fis no', 'belge no', 'belge_no', 'evrak no', 'evrak_no', 'fatura_no'] },
    { key: 'faturaTarihi', label: 'Fatura tarihi', required: true, aliases: ['fatura tarihi', 'evrak tarihi', 'evrak_tarihi', 'belge tarihi', 'tarih'] },
    { key: 'vade', label: 'Vade tarihi', required: true, aliases: ['vade tarihi', 'vade_tarihi', 'vade', 'odeme tarihi'] },
    { key: 'tutar', label: 'Tutar (KDV dahil)', required: true, aliases: ['genel toplam', 'tutar', 'meblag', 'toplam', 'borc', 'kdv dahil tutar'] },
    { key: 'aciklama', label: 'Açıklama', required: false, aliases: ['aciklama', 'aciklama1', 'not'] },
  ],
  banka: [
    { key: 'tarih', label: 'İşlem tarihi', required: true, aliases: ['islem tarihi', 'tarih', 'valor', 'islem_tarihi'] },
    { key: 'tutar', label: 'Tutar', required: true, aliases: ['tutar', 'alacak', 'giris', 'islem tutari', 'miktar'] },
    { key: 'aciklama', label: 'Açıklama', required: true, aliases: ['aciklama', 'islem aciklamasi', 'detay'] },
    { key: 'gonderen', label: 'Gönderen', required: false, aliases: ['gonderen', 'karsi taraf', 'gonderen adi', 'musteri', 'unvan'] },
  ],
}

/** Ayracı ilk satırlardan tahmin eder: ; (Türkçe Excel) , ya da sekme */
export function detectDelimiter(text: string): ';' | ',' | '\t' {
  const head = text.split(/\r?\n/).slice(0, 5).join('\n')
  const count = (c: string) => head.split(c).length - 1
  const scores: [';' | ',' | '\t', number][] = [[';', count(';')], ['\t', count('\t')], [',', count(',') * 0.6]]
  return scores.sort((a, b) => b[1] - a[1])[0][0]
}

/** RFC 4180 uyumlu basit CSV okuyucu: tırnaklı alanlar, kaçışlı tırnak, BOM */
export function parseCSV(text: string, delimiter = detectDelimiter(text)): string[][] {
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
      if (row.some((c) => c.trim() !== '')) rows.push(row.map((c) => c.trim()))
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
export function autoMap(headers: string[], kind: ImportKind): Record<string, number> {
  const map: Record<string, number> = {}
  const used = new Set<number>()
  const norm = headers.map(headerKey)
  for (const pass of ['exact', 'contains'] as const) {
    for (const f of IMPORT_FIELDS[kind]) {
      if (map[f.key] !== undefined) continue
      for (const alias of f.aliases.map(headerKey)) {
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

/** "15.12.2026", "15/12/2026", "15-12-26", "2026-12-15", Excel seri no (46000) → yyyy-mm-dd */
export function parseTRDate(raw: string): ISODate | null {
  const s = raw.trim()
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return validDate(+m[1], +m[2], +m[3]) ? `${m[1]}-${pad(+m[2])}-${pad(+m[3])}` : null
  m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})(?:\s|$)/)
  if (m) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]
    return validDate(y, +m[2], +m[1]) ? `${y}-${pad(+m[2])}-${pad(+m[1])}` : null
  }
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    // Excel tarih seri numarası (1900 tabanlı); kesirli kısım saattir, atılır
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(+s) * 86_400_000)
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
  }
  return null
}

/** "1.250.000,50", "1250000.50", "1,250,000.50", "₺ 1.250", "-500,00 TL" → sayı */
export function parseTRAmount(raw: string): number | null {
  let s = raw.replace(/\s|₺|TL|TRY/gi, '')
  if (!s) return null
  const neg = /^-|^\(.*\)$/.test(s)
  s = s.replace(/[()+-]/g, '')
  const lastComma = s.lastIndexOf(',')
  const lastDot = s.lastIndexOf('.')
  if (lastComma > -1 && lastDot > -1) {
    // Hangisi sondaysa ondalık ayracıdır
    s = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  } else if (lastComma > -1) {
    s = /,\d{1,2}$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  } else if (lastDot > -1) {
    // Yalnız nokta: 1.250.000 (binlik) mi 1250.50 (ondalık) mı?
    const parts = s.split('.')
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) s = s.replace(/\./g, '')
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return null
  const n = Math.round(parseFloat(s) * 100) / 100
  return neg ? -n : n
}

export interface ImportRowResult {
  line: number
  values: Record<string, string>
  parsed?: Record<string, string | number>
  errors: string[]
  warnings: string[]
}

/** Eşlenmiş satırları alan türüne göre çözer ve doğrular */
export function validateRows(rows: string[][], map: Record<string, number>, kind: ImportKind, opts: { existingInvoiceNos?: Set<string> } = {}): ImportRowResult[] {
  const seen = new Set<string>()
  return rows.map((r, idx) => {
    const values: Record<string, string> = {}
    for (const f of IMPORT_FIELDS[kind]) values[f.key] = map[f.key] !== undefined ? (r[map[f.key]] ?? '') : ''
    const errors: string[] = []
    const warnings: string[] = []
    const parsed: Record<string, string | number> = {}
    for (const f of IMPORT_FIELDS[kind]) if (f.required && !values[f.key]) errors.push(`${f.label} boş`)
    const date = (key: string, label: string) => {
      if (!values[key]) return
      const d = parseTRDate(values[key])
      if (d) parsed[key] = d
      else errors.push(`${label} okunamadı: "${values[key]}"`)
    }
    if (kind === 'fatura') {
      date('faturaTarihi', 'Fatura tarihi')
      date('vade', 'Vade tarihi')
      if (parsed.vade && parsed.faturaTarihi && parsed.vade < parsed.faturaTarihi) errors.push('Vade, fatura tarihinden önce olamaz')
      const no = values.faturaNo
      if (no && seen.has(no)) errors.push('Dosyada aynı fatura no iki kez var')
      else if (no && opts.existingInvoiceNos?.has(no)) warnings.push('Bu fatura zaten kayıtlı; atlanacak')
      if (no) seen.add(no)
      parsed.faturaNo = no
      parsed.cariKod = values.cariKod
      parsed.unvan = values.unvan
      parsed.aciklama = values.aciklama
    } else {
      date('tarih', 'İşlem tarihi')
      parsed.aciklama = values.aciklama
      parsed.gonderen = values.gonderen
    }
    if (values.tutar) {
      const n = parseTRAmount(values.tutar)
      if (n === null) errors.push(`Tutar okunamadı: "${values.tutar}"`)
      else if (n <= 0) (kind === 'banka' ? warnings : errors).push(kind === 'banka' ? 'Çıkış hareketi; tahsilat olmadığı için atlanacak' : 'Tutar sıfırdan büyük olmalı')
      else parsed.tutar = n
    }
    return { line: idx + 2, values, parsed, errors, warnings }
  })
}
