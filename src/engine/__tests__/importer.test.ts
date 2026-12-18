import { describe, expect, it } from 'vitest'
import { autoMap, detectDelimiter, parseCSV, parseTRAmount, parseTRDate, validateRows } from '../importer'

describe('parseCSV', () => {
  it('noktalı virgül, tırnaklı alan ve BOM ile çalışır', () => {
    const rows = parseCSV('\ufeffKod;Unvan;Tutar\r\n120.01;"Deneme; Ambalaj ""Örnek"" A.Ş.";1.250,50\r\n\r\n')
    expect(rows).toEqual([['Kod', 'Unvan', 'Tutar'], ['120.01', 'Deneme; Ambalaj "Örnek" A.Ş.', '1.250,50']])
  })
  it('ayracı tahmin eder', () => {
    expect(detectDelimiter('a;b;c\n1;2;3')).toBe(';')
    expect(detectDelimiter('a\tb\tc\n1\t2\t3')).toBe('\t')
    expect(detectDelimiter('a,b,c\n1,2,3')).toBe(',')
  })
})

describe('parseTRDate', () => {
  it.each([
    ['15.12.2026', '2026-12-15'],
    ['5/1/2027', '2027-01-05'],
    ['15-12-26', '2026-12-15'],
    ['2026-12-15', '2026-12-15'],
    ['46006', '2025-12-15'],
    ['46006.75', '2025-12-15'],
  ])('%s → %s', (raw, iso) => expect(parseTRDate(raw)).toBe(iso))
  it('geçersiz günleri reddeder', () => {
    expect(parseTRDate('31.02.2026')).toBeNull()
    expect(parseTRDate('yarın')).toBeNull()
  })
})

describe('parseTRAmount', () => {
  it.each([
    ['1.250.000,50', 1250000.5],
    ['1250000.50', 1250000.5],
    ['1,250,000.50', 1250000.5],
    ['₺ 1.250', 1250],
    ['72.600,00 TL', 72600],
    ['-500,00', -500],
    ['1250,5', 1250.5],
  ])('%s → %s', (raw, n) => expect(parseTRAmount(raw)).toBe(n))
  it('sayı olmayanı reddeder', () => expect(parseTRAmount('abc')).toBeNull())
})

describe('autoMap', () => {
  it('Logo benzeri başlıkları eşler', () => {
    const m = autoMap(['Cari Hesap Kodu', 'Cari Hesap Ünvanı', 'Fiş No', 'Tarih', 'Vade Tarihi', 'Tutar', 'Açıklama'], 'fatura')
    expect(m).toEqual({ cariKod: 0, unvan: 1, faturaNo: 2, faturaTarihi: 3, vade: 4, tutar: 5, aciklama: 6 })
  })
  it('Mikro/Netsis benzeri alt çizgili başlıkları eşler', () => {
    const m = autoMap(['CARI_KOD', 'CARI_ISIM', 'BELGE_NO', 'TARIH', 'VADE_TARIHI', 'TUTAR'], 'fatura')
    expect(m).toMatchObject({ cariKod: 0, unvan: 1, faturaNo: 2, faturaTarihi: 3, vade: 4, tutar: 5 })
  })
})

describe('validateRows', () => {
  const map = { cariKod: 0, unvan: 1, faturaNo: 2, faturaTarihi: 3, vade: 4, tutar: 5 }
  it('hatalı ve tekrarlı satırları işaretler', () => {
    const res = validateRows(
      [
        ['120.1', 'Örnek A.Ş.', 'F1', '01.12.2026', '31.12.2026', '1.000,00'],
        ['120.1', 'Örnek A.Ş.', 'F1', '01.12.2026', '31.12.2026', '1.000,00'],
        ['120.2', 'Deneme Ltd.', 'F2', '01.12.2026', '01.11.2026', 'abc'],
        ['120.3', 'Kayıtlı Ltd.', 'F3', '01.12.2026', '31.12.2026', '500'],
      ],
      map,
      'fatura',
      { existingInvoiceNos: new Set(['F3']) },
    )
    expect(res[0].errors).toEqual([])
    expect(res[0].parsed).toMatchObject({ vade: '2026-12-31', tutar: 1000 })
    expect(res[1].errors).toContain('Dosyada aynı fatura no iki kez var')
    expect(res[2].errors.length).toBe(2)
    expect(res[3].warnings[0]).toMatch(/zaten kayıtlı/)
  })
})
