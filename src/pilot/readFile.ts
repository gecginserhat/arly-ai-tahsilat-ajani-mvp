/** Seçilen dosyayı satırlara çevirir: Excel, CSV, sekmeli metin ve .xls adıyla kaydedilmiş HTML tablo */
import { parseCSV, type Cell, type Row } from '../engine/importer'

export interface Sheet {
  name: string
  rows: Row[]
}

export class FileError extends Error {}

const starts = (b: Uint8Array, ...sig: number[]) => sig.every((x, i) => b[i] === x)

/** UTF-8, UTF-16 ve eski Türkçe Windows kodlaması */
export function decodeText(b: Uint8Array): string {
  if (starts(b, 0xff, 0xfe)) return new TextDecoder('utf-16le').decode(b)
  if (starts(b, 0xfe, 0xff)) return new TextDecoder('utf-16be').decode(b)
  const utf8 = new TextDecoder('utf-8').decode(b)
  return utf8.includes('\ufffd') ? new TextDecoder('windows-1254').decode(b) : utf8
}

export async function readFile(buf: ArrayBuffer): Promise<Sheet[]> {
  const bytes = new Uint8Array(buf)
  if (!bytes.length) throw new FileError('Dosya boş.')
  if (starts(bytes, 0x25, 0x50, 0x44, 0x46)) throw new FileError('Bu bir PDF dosyası. Muhasebe programınızdan listeyi Excel ya da CSV olarak alın.')
  const isExcel = starts(bytes, 0x50, 0x4b) || starts(bytes, 0xd0, 0xcf)
  // Dosya türü uzantıya göre değil içeriğe göre anlaşılır: birçok program HTML ya da metni ".xls" adıyla kaydeder
  if (!isExcel) {
    const text = decodeText(bytes)
    if (/<table|<html/i.test(text.slice(0, 5000))) return readWorkbook(text, true)
    // İlk satırdaki "sep=;" Excel'e ayraç bildirir, veri değildir
    const sep = text.replace(/^\ufeff/, '').match(/^sep=(.)\r?\n/i)
    const rows = sep ? parseCSV(text.replace(/^\ufeff?sep=.\r?\n/i, '\n'), sep[1], true) : parseCSV(text, undefined, true)
    return nonEmpty([{ name: '', rows }])
  }
  return readWorkbook(bytes, false)
}

function nonEmpty(sheets: Sheet[]): Sheet[] {
  const out = sheets.filter((s) => s.rows.some((r) => r.some((c) => c !== '')))
  if (!out.length) throw new FileError('Dosyada dolu satır bulunamadı.')
  return out
}

async function readWorkbook(data: Uint8Array | string, html: boolean): Promise<Sheet[]> {
  // SheetJS yalnız gerektiğinde yüklenir
  const XLSX = await import('xlsx')
  let wb
  try {
    // raw: HTML tablodaki "1.250" metni 1,25 sayısına çevrilmesin
    wb = XLSX.read(data, { type: html ? 'string' : 'array', raw: html, cellNF: true })
  } catch (e) {
    throw new FileError(/password-protected/i.test(String(e)) ? 'Dosya şifreli. Şifresini kaldırıp yeniden kaydedin.' : 'Excel dosyası açılamadı, bozuk olabilir. Excel\'de yeniden kaydedip deneyin.')
  }
  const date1904 = wb.Workbook?.WBProps?.date1904 ?? false
  const sheets = wb.SheetNames.map((name): Sheet => {
    const ws = wb.Sheets[name]
    if (!ws['!ref']) return { name, rows: [] }
    const range = XLSX.utils.decode_range(ws['!ref'])
    const cell = (r: number, c: number): Cell => {
      const x = ws[XLSX.utils.encode_cell({ r, c })]
      if (!x || x.v === undefined || x.v === null) return ''
      if (x.t === 'e') return String(x.w ?? '#HATA')
      if (x.t === 'd') return toDay(x.v as Date)
      if (x.t !== 'n') return String(x.v).trim()
      const fmt = String(x.z ?? '')
      const n = x.v as number
      if (fmt && XLSX.SSF.is_date(fmt)) {
        const d = XLSX.SSF.parse_date_code(n, { date1904 })
        return d ? `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}` : n
      }
      // Para birimi yalnız hücre biçiminde yazıyor olabilir: 1.250 sayısı ekranda "$1,250" görünür
      const foreign = /US\$|\[\$\$|"\$"|^\$|\\\$|USD/i.test(fmt) ? 'USD' : /€|EUR/i.test(fmt) ? 'EUR' : /£|GBP/i.test(fmt) ? 'GBP' : ''
      return foreign ? `${n.toFixed(2)} ${foreign}` : n
    }
    const rows: Row[] = []
    // Baştaki boş satırlar da sayılır; satır numarası Excel'dekiyle aynı olur
    for (let r = 0; r <= range.e.r; r++) {
      const row: Row = []
      for (let c = 0; c <= range.e.c; c++) row.push(r < range.s.r ? '' : cell(r, c))
      rows.push(row)
    }
    // Dikey birleştirilmiş hücre (ör. müşteri adı) altındaki satırlar için de geçerlidir
    for (const m of ws['!merges'] ?? []) if (m.s.c === m.e.c) for (let r = m.s.r + 1; r <= m.e.r; r++) if (rows[r]) rows[r][m.s.c] = rows[m.s.r][m.s.c]
    while (rows.length && rows[rows.length - 1].every((c) => c === '')) rows.pop()
    return { name, rows }
  })
  return nonEmpty(sheets)
}

const toDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
