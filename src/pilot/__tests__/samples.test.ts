import { describe, expect, it } from 'vitest'
import { acceptedRows, checkTotals, missingFields, prepare, validateRows } from '../../engine/importer'
import { loadSample } from '../../samples'
import { matchCustomers } from '../mergeList'
import { emptyData } from '../model'
import { readFile } from '../readFile'

async function load(file: string) {
  const sheets = await readFile(await loadSample(file))
  const { headerRow, map } = prepare(sheets[0].rows)
  const rows = validateRows(sheets[0].rows, map, { headerRow, today: '2026-12-24' })
  const accepted = acceptedRows(rows)
  return { sheets, headerRow, map, rows, accepted, totals: checkTotals(rows, accepted), kinds: rows.map((r) => r.kind) }
}

describe('10 bozuk örnek dosya', () => {
  it('1: başlık satırı olmayan dosyada sütunları içerikten bulur', async () => {
    const f = await load('01-basliksiz.csv')
    expect(f.headerRow).toBe(-1)
    expect(f.map).toEqual({ unvan: 0, faturaNo: 1, faturaTarihi: 2, vade: 3, kalan: 4, telefon: 5 })
    expect(f.accepted.length).toBe(5)
    expect(f.rows[0]).toMatchObject({ line: 1, name: 'Deniz Mobilya Ltd. Şti.', dueDate: '2026-10-31', remaining: 18500 })
    expect(f.totals.currencies).toEqual([{ currency: 'TRY', declared: undefined, inFile: 80900.5, accepted: 80900.5 }])
    expect(f.totals.warnings).toEqual([])
  })
  it('2: rapor başlığını geçer, ara toplamı ve genel toplamı fatura saymaz', async () => {
    const f = await load('02-rapor-baslikli.xlsx')
    expect(f.headerRow).toBe(3)
    expect(f.kinds).toEqual(['hazir', 'hazir', 'toplam', 'hazir', 'toplam', 'toplam'])
    expect(f.rows[0]).toMatchObject({ line: 5, issueDate: '2026-09-01', dueDate: '2026-10-01' })
    expect(f.totals).toMatchObject({ currencies: [{ declared: 48400.75, accepted: 48400.75 }], warnings: [] })
  })
  it('3: kalanı fatura tutarı eksi ödenen olarak hesaplar', async () => {
    const f = await load('03-fatura-ve-odenen.xlsx')
    expect(missingFields(f.map)).toEqual([])
    expect(f.rows.map((r) => [r.remaining, r.kind])).toEqual([[7000, 'hazir'], [8000, 'hazir'], [0, 'kapali'], [-500, 'hatali']])
    expect(f.totals.warnings.length).toBe(1)
  })
  it('4: eski Türkçe kodlamayı doğru okur', async () => {
    const f = await load('04-eski-turkce.csv')
    expect(f.accepted.map((r) => r.name)).toEqual(['Şahin Çeşitli Gıda', 'İğde Bağcılık', 'Yağmur Örgü'])
  })
  it('5: UTF-16, sekmeli, farklı tarih yazımları, tekrar eden başlık', async () => {
    const f = await load('05-sekmeli-utf16.txt')
    expect(f.kinds).toEqual(['hazir', 'baslik', 'hazir', 'hazir', 'toplam'])
    expect(f.accepted.map((r) => [r.line, r.dueDate])).toEqual([[2, '2026-11-05'], [5, '2026-12-12'], [6, '2026-12-31']])
    expect(f.totals.warnings).toEqual([])
  })
  it('6: dövizi TL ile toplamaz, tanımadığı para birimini almaz', async () => {
    const f = await load('06-dovizli.xlsx')
    expect(f.totals.currencies.map((c) => [c.currency, c.accepted])).toEqual([['TRY', 42500], ['USD', 2500], ['EUR', 1800]])
    expect(f.rows.find((r) => r.kind === 'hatali')!.errors).toEqual(['Para birimi tanınmadı: "JPY"'])
  })
  it('7: aynı yazımı birleştirir, emin olmadığını sorar', async () => {
    const f = await load('07-ayni-musteri.csv')
    const m = matchCustomers(emptyData(), f.accepted)
    // "YILDIZ GIDA LTD. ŞTİ." ile "Yıldız Gıda Ltd Şti" kesin aynı
    expect(m.groups.length).toBe(6)
    expect(m.questions.map((q) => [q.a.name, q.b.name])).toEqual([
      ['YILDIZ GIDA LTD. ŞTİ.', 'Yıldız Gıda'], ['YILDIZ GIDA LTD. ŞTİ.', 'Yıldız İnşaat'], ['Yıldız Gıda', 'Yıldız İnşaat'], ['Öz-Kar Metal', 'Özkar Metal'],
    ])
  })
  it('8: okunamayan her satırı sebebiyle gösterir', async () => {
    const f = await load('08-bozuk-satirlar.csv')
    expect(f.rows.filter((r) => r.kind === 'hatali').map((r) => [r.line, r.errors[0]])).toEqual([
      [3, 'Vade okunamadı: "31.02.2026"'], [4, 'Vade boş'], [5, 'Kalan tutar okunamadı: "yaklaşık beş bin"'],
      [6, 'Kalan tutar eksi: iade, alacak ya da fazla ödeme olabilir'], [7, 'Müşteri adı boş'],
    ])
    expect(f.rows[7].duplicateOf).toBe(8)
    expect(f.accepted.length).toBe(2)
    expect(f.totals.unreadable).toEqual([5])
  })
  it('9: ay/gün sırasını tanır, bölünen tutarı 2 TL diye almaz', async () => {
    const f = await load('09-ingilizce-bicim.csv')
    expect(f.accepted.map((r) => [r.dueDate, r.remaining])).toEqual([['2026-11-30', 12500], ['2026-12-05', 3200.5], ['2026-12-20', 1000]])
    expect(f.rows[3].errors[0]).toMatch(/fazla sütun/)
  })
  it('10: toplam tutmayınca uyarır, birleştirilmiş hücreyi doldurur', async () => {
    const f = await load('10-toplam-tutmuyor.xlsx')
    expect(f.sheets.map((s) => s.name)).toEqual(['Alacaklar', 'Eski Notlar'])
    expect(f.accepted.map((r) => [r.name, r.remaining])).toEqual([['Bakır Isı', 1234.57], ['Bakır Isı', 2000], ['Kalay Mutfak', 5000]])
    expect(f.totals.warnings[0]).toMatch(/9\.234,57 TL yazıyor, satırların toplamı 8\.234,57 TL/)
  })
})

describe('dosya türü', () => {
  const buf = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer
  it('.xls adıyla kaydedilmiş HTML tabloda "1.250" metnini 1,25 yapmaz', async () => {
    const [s] = await readFile(buf('<html><meta charset="utf-8"><table><tr><td>Müşteri</td><td>Vade</td><td>Kalan</td></tr><tr><td>Örnek</td><td>03.04.2026</td><td>1.250</td></tr></table></html>'))
    const { headerRow, map } = prepare(s.rows)
    expect(validateRows(s.rows, map, { headerRow, today: '2026-12-24' })[0]).toMatchObject({ dueDate: '2026-04-03', remaining: 1250 })
  })
  it('boş dosya ve PDF için anlaşılır hata verir', async () => {
    await expect(readFile(new ArrayBuffer(0))).rejects.toThrow('Dosya boş')
    await expect(readFile(buf('%PDF-1.4'))).rejects.toThrow('PDF')
    await expect(readFile(buf('PK\u0003\u0004bozuk'))).rejects.toThrow('açılamadı')
  })
})
