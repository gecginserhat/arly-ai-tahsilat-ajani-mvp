import { describe, expect, it } from 'vitest'
import { acceptedRows, autoMap, checkTotals, detectDateOrder, detectDelimiter, parseCSV, parseMoney, parseTRAmount, parseTRDate, validateRows, type ColumnMap, type Row } from '../importer'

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
    const m = autoMap(['Cari Hesap Kodu', 'Cari Hesap Ünvanı', 'Fiş No', 'Tarih', 'Vade Tarihi', 'Tutar', 'Açıklama'])
    expect(m).toEqual({ cariKod: 0, unvan: 1, faturaNo: 2, faturaTarihi: 3, vade: 4, tutar: 5 })
  })
  it('Mikro/Netsis benzeri alt çizgili başlıkları eşler', () => {
    const m = autoMap(['CARI_KOD', 'CARI_ISIM', 'BELGE_NO', 'TARIH', 'VADE_TARIHI', 'TUTAR'])
    expect(m).toMatchObject({ cariKod: 0, unvan: 1, faturaNo: 2, faturaTarihi: 3, vade: 4, tutar: 5 })
  })
})

const read = (rows: Row[], map: ColumnMap = { cariKod: 0, unvan: 1, faturaNo: 2, faturaTarihi: 3, vade: 4, tutar: 5 }) =>
  validateRows(rows, map, { headerRow: -1, today: '2026-12-24' })

describe('validateRows', () => {
  it('hatalı ve tekrarlı satırları işaretler', () => {
    const res = read([
      ['120.1', 'Örnek A.Ş.', 'F1', '01.12.2026', '31.12.2026', '1.000,00'],
      ['120.1', 'Örnek A.Ş.', 'F1', '01.12.2026', '31.12.2026', '1.000,00'],
      ['120.2', 'Deneme Ltd.', 'F2', '01.12.2026', '', 'abc'],
      ['120.3', 'Taksit Ltd.', 'F3', '01.12.2026', '31.12.2026', '500'],
      ['120.3', 'Taksit Ltd.', 'F3', '01.12.2026', '31.01.2027', '500'],
    ])
    expect(res[0]).toMatchObject({ kind: 'hazir', dueDate: '2026-12-31', remaining: 1000 })
    expect(res[1].duplicateOf).toBe(1)
    expect(res[2]).toMatchObject({ kind: 'hatali', errors: ['Fatura tutarı okunamadı: "abc"', 'Vade boş'] })
    expect(res[4].duplicateOf).toBeUndefined()
    expect(acceptedRows(res).length).toBe(3)
    expect(acceptedRows(res, new Set([2])).length).toBe(4)
  })
  it('fatura no olmadan çalışır', () => {
    expect(read([['Örnek', '01.12.2026', '100']], { unvan: 0, vade: 1, kalan: 2 })[0].kind).toBe('hazir')
  })
  it('kalanı fatura tutarı ve ödenenden hesaplar; dosyada kalan varsa onu alır', () => {
    const map = { unvan: 0, vade: 1, tutar: 2, odenen: 3, kalan: 4 }
    const res = read([
      ['A Ltd', '01.12.2026', 1000, 250, ''],
      ['B Ltd', '01.12.2026', 1000, '', ''],
      ['C Ltd', '01.12.2026', 1000, 250, 700],
      ['D Ltd', '01.12.2026', 1000, 1000, ''],
      ['E Ltd', '01.12.2026', 1000, 1200, ''],
      ['F Ltd', '01.12.2026', 1000, 'bin', ''],
    ], map)
    expect(res.map((r) => r.remaining)).toEqual([750, 1000, 700, 0, -200, undefined])
    expect(res.map((r) => r.kind)).toEqual(['hazir', 'hazir', 'hazir', 'kapali', 'hatali', 'hatali'])
    expect(res[2].warnings.length).toBe(1)
  })
  it('toplam satırını faturadan ayırır, adında toplam geçen müşteriyi ayırmaz', () => {
    const map = { unvan: 0, vade: 1, kalan: 2 }
    const kinds = (rows: Row[]) => read(rows, map).map((r) => r.kind)
    expect(kinds([['A', '01.12.2026', 60], ['B', '01.12.2026', 40], ['GENEL TOPLAM', '', 100]])).toEqual(['hazir', 'hazir', 'toplam'])
    expect(kinds([['A', '01.12.2026', 60], ['A Ltd Toplamı:', '', 60]])).toEqual(['hazir', 'toplam'])
    expect(kinds([['A', '01.12.2026', 60], ['', '', 60]])).toEqual(['hazir', 'toplam'])
    expect(kinds([['A', '01.12.2026', 60], ['', '', 55]])).toEqual(['hazir', 'hatali'])
    expect(kinds([['Toplam Gıda', '01.12.2026', 60], ['Toplam Gıda', '', 60]])).toEqual(['hazir', 'hatali'])
  })
})

describe('Aşama 0 bulguları', () => {
  it('Excel sayı hücresini binlik sanmaz', () => {
    expect(parseTRAmount(1234.567)).toBe(1234.57)
    expect(parseTRAmount('1234.567')).toBe(1234.57)
    expect(parseTRAmount('0.125')).toBe(0.13)
    expect(parseTRAmount('1234,567')).toBe(1234.57)
    expect(parseTRAmount('1.250')).toBe(1250)
    expect(parseTRAmount('500,00-')).toBe(-500)
    expect(parseTRAmount('1.250.-')).toBe(1250)
    expect(parseTRAmount('12-34')).toBeNull()
  })
  it('kalan sütununu fatura tutarına tercih eder', () => {
    expect(autoMap(['Müşteri', 'Fatura Tutarı', 'Ödenen', 'Kalan', 'Vade Tarihi'])).toEqual({ unvan: 0, tutar: 1, odenen: 2, kalan: 3, vade: 4 })
    expect(autoMap(['Firma', 'Son Ödeme Tarihi', 'Bakiye', 'Döviz'])).toEqual({ unvan: 0, vade: 1, kalan: 2, doviz: 3 })
    expect(autoMap(['Müşteri No', 'Müşteri Telefonu', 'Müşteri', 'Ödenen Tutar', 'Tutar (TL)'])).toEqual({ cariKod: 0, telefon: 1, unvan: 2, odenen: 3, tutar: 4 })
  })
  it.each([
    ['2026/12/15'], ['2026.12.15'], ['15 Aralık 2026'], ['15-Ara-26'], ['20261215'], ['15.12.2026 00:00:00'],
  ])('tarih %s', (s) => expect(parseTRDate(s)).toBe('2026-12-15'))
  it('ay/gün sıralı sütunu tanır', () => {
    expect(detectDateOrder(['03/04/2026', '12/31/2026'])).toBe('ay-gun')
    expect(detectDateOrder(['03/04/2026', '31/12/2026'])).toBe('gun-ay')
    expect(parseTRDate('12/31/2026', 'ay-gun')).toBe('2026-12-31')
  })
  it('para birimini okur', () => {
    expect(parseMoney('1.250 USD')).toEqual({ amount: 1250, currency: 'USD' })
    expect(parseMoney('$1.250')).toEqual({ amount: 1250, currency: 'USD' })
    expect(parseMoney('€ 500,50')).toEqual({ amount: 500.5, currency: 'EUR' })
    expect(parseMoney('1250TL')).toEqual({ amount: 1250, currency: 'TRY' })
    expect(parseMoney('750,00 (A)')).toMatchObject({ amount: -750 })
  })
  it('dövizi TL ile toplamaz', () => {
    const rows = read([['A', '01.12.2026', '100'], ['B', '01.12.2026', '50 USD'], ['Toplam', '', '150']], { unvan: 0, vade: 1, kalan: 2 })
    const t = checkTotals(rows, acceptedRows(rows))
    expect(t.currencies.map((c) => [c.currency, c.accepted])).toEqual([['TRY', 100], ['USD', 50]])
    expect(t.warnings[0]).toMatch(/farklı para birimlerini birlikte/)
  })
})
