import { describe, expect, it } from 'vitest'
import { classifyReply, extractAmount, extractDate, extractFraction, lastBusinessDayOfWeek } from '../replyParser'
import { TODAY } from './helpers'

// TODAY = 18.12.2026 cuma
const ctx = { today: TODAY, openAmount: 100_000 }

describe('tarih yakalama', () => {
  it.each([
    ['cuma günü ödeyeceğiz', '2026-12-25'],
    ['pazartesi gönderiyoruz', '2026-12-21'],
    ['haftaya salı', '2026-12-22'],
    ['yarın hesabınızda', '2026-12-19'],
    ["ayın 15'inde", '2027-01-15'],
    ["ayın 28'inde", '2026-12-28'],
    ['ay sonunda', '2026-12-31'],
    ['3 gün içinde', '2026-12-21'],
    ['iki gün içinde', '2026-12-20'],
    ['15.01.2027 tarihinde', '2027-01-15'],
    ['5 ocak', '2027-01-05'],
  ])('"%s" → %s', (text, expected) => {
    expect(extractDate(text, TODAY)?.date).toBe(expected)
  })

  it('"pazarlama" kelimesini pazar günü sanmaz', () => {
    expect(extractDate('pazarlama ekibine sorduk', TODAY)).toBeUndefined()
  })
})

describe('tutar ve oran yakalama', () => {
  it.each([
    ['40.000 TL gönderebiliriz', 40_000],
    ['50 bin TL', 50_000],
    ['1.250.000,50 ₺ ödenecek', 1_250_000.5],
    ['8500 TL', 8_500],
  ])('"%s" → %d', (text, expected) => {
    expect(extractAmount(text)?.amount).toBe(expected)
  })

  it('tarihi tutar sanmaz', () => {
    expect(extractAmount('15.01.2027 tarihinde')).toBeUndefined()
  })

  it.each([
    ['yarısını gönderiyoruz', 0.5],
    ["%30'unu", 0.3],
    ['yüzde 40', 0.4],
    ['üçte birini', 1 / 3],
  ])('"%s" → %d', (text, expected) => {
    expect(extractFraction(text)?.fraction).toBeCloseTo(expected)
  })
})

describe('cevap sınıflandırma', () => {
  it('ödeme sözü + tarih', () => {
    const r = classifyReply('Merhaba, faturanın ödemesini cuma günü yapacağız.', ctx)
    expect(r.label).toBe('odeme_sozu')
    expect(r.extracted.date).toBe('2026-12-25')
    expect(r.confidence).toBeGreaterThan(0.7)
  })

  it('kısmi ödeme: "yarısını" oranını tutara çevirir', () => {
    const r = classifyReply("Yarısını ayın 26'sında gönderebiliriz, kalanını ocakta kapatırız.", ctx)
    expect(r.label).toBe('kismi_odeme')
    expect(r.extracted.amount).toBe(50_000)
    expect(r.extracted.date).toBe('2026-12-26')
  })

  it('açık bakiyenin altında tutar sözü kısmi ödemedir', () => {
    const r = classifyReply('Haftaya salı 40.000 TL gönderebiliriz.', ctx)
    expect(r.label).toBe('kismi_odeme')
    expect(r.extracted.amount).toBe(40_000)
  })

  it('itiraz ve nedeni', () => {
    expect(classifyReply('Kolilerin bir kısmı ezik geldi, kalite çok kötü.', ctx).extracted.disputeReason).toBe('kalite')
    const r = classifyReply('1.200 adet eksik teslim edildi, ödeme yapamayız.', ctx)
    expect(r.label).toBe('itiraz')
    expect(r.extracted.disputeReason).toBe('eksik_teslimat')
    expect(classifyReply('Anlaştığımız fiyat uygulanmamış.', ctx).extracted.disputeReason).toBe('fiyat')
  })

  it('bilgi isteği', () => {
    expect(classifyReply('Fatura kopyasını gönderir misiniz?', ctx).label).toBe('bilgi_istegi')
    expect(classifyReply('Güncel ekstre ve IBAN bilgisini paylaşır mısınız?', ctx).label).toBe('bilgi_istegi')
  })

  it('kaçamak cevap belirsizdir ve aranmayı önerir', () => {
    const r = classifyReply('Muhasebeye ilettim, dönüş yapacağız.', ctx)
    expect(r.label).toBe('belirsiz')
    expect(r.suggestedAction).toMatch(/telefonla ara/)
  })

  it('hiçbir sinyal yoksa düşük güvenle belirsiz', () => {
    const r = classifyReply('Merhaba', ctx)
    expect(r.label).toBe('belirsiz')
    expect(r.confidence).toBeLessThan(0.5)
  })

  it('büyük harfli ve İ içeren metni de okur', () => {
    expect(classifyReply('İTİRAZ EDİYORUZ, FİYAT YANLIŞ', ctx).label).toBe('itiraz')
  })
})

describe('"bu hafta içinde" haftanın son iş günüdür', () => {
  it.each([
    ['2026-12-21', '2026-12-25'], // pazartesi → cuma
    ['2026-12-24', '2026-12-25'], // perşembe → cuma
    ['2026-12-25', '2026-12-25'], // cuma → bugün
    ['2026-12-26', '2027-01-01'], // cumartesi → gelecek cuma
  ])('%s → %s', (today, expected) => {
    expect(lastBusinessDayOfWeek(today)).toBe(expected)
    const c = classifyReply("%50'sini bu hafta içinde gönderiyoruz, kalanı ay sonunda.", { today, openAmount: 36_300 })
    expect(c.label).toBe('kismi_odeme')
    expect(c.extracted.date).toBe(expected)
  })
})

it('sunum senaryosundaki tam ödeme cümlesi ödeme sözü olarak okunur (tutar fatura tutarıyla aynı)', () => {
  const c = classifyReply('Merhaba, DNM2026004496 numaralı faturanın 60.288,00 TL tutarındaki ödemesini 23.12.2026 tarihinde havale ile yapacağız. İyi çalışmalar.', { today: '2026-12-21', openAmount: 60_288 })
  expect(c.label).toBe('odeme_sozu')
  expect(c.extracted.date).toBe('2026-12-23')
  expect(c.extracted.amount).toBe(60_288)
})
