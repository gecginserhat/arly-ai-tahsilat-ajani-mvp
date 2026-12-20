import { describe, expect, it } from 'vitest'
import { describeOutcome, describeOutcomes, promisesSettledBy } from '../reconcile'
import { genitiveTR, withNumberSuffix } from '../text'
import type { PaymentPromise } from '../../types'

const promise = (id: string, invoiceIds: string[], promisedDate: string, amount = 1000): PaymentPromise => ({
  id, customerId: 'c1', invoiceIds, promisedDate, amount, createdAt: '2026-12-10T10:00:00', source: 'phone', status: 'bekliyor', createdBy: 'u1',
})

describe('Türkçe ilgi eki', () => {
  it.each([
    ['Spil Komponent', "Spil Komponent'in"],
    ['Ödemiş Yayla', "Ödemiş Yayla'nın"],
    ['Konak Dijital', "Konak Dijital'in"],
    ['Başkent Medikal', "Başkent Medikal'in"],
    ['Urla Bağevi', "Urla Bağevi'nin"],
    ['Torbalı Ahşap', "Torbalı Ahşap'ın"],
    ['Efes Kuruyemiş', "Efes Kuruyemiş'in"],
    ['Bornova Sütçüleri', "Bornova Sütçüleri'nin"],
    ['Kordonboyu Gıda', "Kordonboyu Gıda'nın"],
    ['Uludağ Örme', "Uludağ Örme'nin"],
    ['Mersinli Narenciye', "Mersinli Narenciye'nin"],
    ['Aliağa Liman Kimya', "Aliağa Liman Kimya'nın"],
    ['Gediz Ovası Tarım', "Gediz Ovası Tarım'ın"],
    ['Menemen Toprak Seramik', "Menemen Toprak Seramik'in"],
    ['Pamukkale Zeytinyağı', "Pamukkale Zeytinyağı'nın"],
    ['Çamlık Havlu', "Çamlık Havlu'nun"],
    ['Gaziemir Yedek Parça', "Gaziemir Yedek Parça'nın"],
  ])('%s → %s', (name, expected) => expect(genitiveTR(name)).toBe(expected))
})

describe('eşleşmenin kapattığı söz', () => {
  it('eşleşen faturayı kapsayan sözü seçer', () => {
    const a = promise('p1', ['i1'], '2026-12-20')
    const b = promise('p2', ['i2'], '2026-12-27')
    expect(promisesSettledBy([a, b], ['i2']).map((p) => p.id)).toEqual(['p2'])
  })
  it('kapsayan yoksa en yakın tarihli bekleyen sözü seçer', () => {
    const a = promise('p1', ['i1'], '2026-12-27')
    const b = promise('p2', ['i2'], '2026-12-22')
    expect(promisesSettledBy([a, b], ['i9']).map((p) => p.id)).toEqual(['p2'])
  })
  it('bekleyen söz yoksa boş döner', () => expect(promisesSettledBy([], ['i1'])).toEqual([]))
})

describe('ajan özeti', () => {
  it('söz ve taslak birlikte', () => {
    expect(describeOutcome({ customerName: 'Spil Komponent', kept: [{ promisedDate: '2026-12-27', promised: 5000, paid: 5000 }], withdrawn: 1 }))
      .toBe("Spil Komponent'in 27.12 sözü tutuldu olarak kapatıldı, 1 taslak geri çekildi.")
  })
  it('tutar farkını yazar', () => {
    expect(describeOutcome({ customerName: 'Ödemiş Yayla', kept: [{ promisedDate: '2026-12-23', promised: 40000, paid: 35000 }], withdrawn: 0 }))
      .toBe("Ödemiş Yayla'nın 23.12 sözü tutuldu olarak kapatıldı (söz 40.000,00 TL, gelen 35.000,00 TL: 5.000,00 TL eksik).")
  })
  it('yalnız taslak geri çekildiyse', () => {
    expect(describeOutcome({ customerName: 'Konak Dijital', kept: [], withdrawn: 2 })).toBe("Konak Dijital'in 2 taslak geri çekildi.")
  })
  it('yapılacak iş yoksa boş', () => expect(describeOutcome({ customerName: 'X', kept: [], withdrawn: 0 })).toBe(''))
  it('toplu eşleşmede sayıları toplar', () => {
    expect(describeOutcomes([
      { customerName: 'A', kept: [{ promisedDate: '2026-12-20', promised: 1, paid: 1 }], withdrawn: 1 },
      { customerName: 'B', kept: [], withdrawn: 2 },
      { customerName: 'C', kept: [], withdrawn: 0 },
    ])).toBe('1 ödeme sözü tutuldu olarak kapatıldı, 3 taslak geri çekildi.')
  })
})

describe('sayıya iyelik eki', () => {
  it.each([
    ['%40', "%40'ı"], ['%50', "%50'si"], ['%3', "%3'ü"], ['%10', "%10'u"], ['%100', "%100'ü"], ['%5,39', "%5,39'u"],
    ['%6', "%6'sı"], ['%2', "%2'si"], ['%0', "%0'ı"], ['%25', "%25'i"], ['%60', "%60'ı"], ['1.000', "1.000'i"],
  ])('%s → %s', (input, expected) => expect(withNumberSuffix(input)).toBe(expected))
})
