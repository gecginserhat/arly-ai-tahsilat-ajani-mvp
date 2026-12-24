import { describe, expect, it } from 'vitest'
import { classifyReply, extractAmount, extractDate, extractFraction, lastBusinessDayOfWeek } from '../replyParser'
import { TODAY } from './helpers'

// TODAY = 18.12.2026 cuma
const ctx = { today: TODAY, open: { TRY: 100_000 } }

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

  it('bizden belge istemek söz değildir, kullanıcıya bildirilir', () => {
    for (const t of ['Fatura kopyasını gönderir misiniz?', 'Güncel ekstre ve IBAN bilgisini paylaşır mısınız?']) {
      expect(classifyReply(t, ctx)).toMatchObject({ label: 'belirsiz', extracted: {}, notes: [expect.stringContaining('istiyor')] })
    }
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
    const c = classifyReply("%50'sini bu hafta içinde gönderiyoruz, kalanı ay sonunda.", { today, open: { TRY: 36_300 } })
    expect(c.label).toBe('kismi_odeme')
    expect(c.extracted.date).toBe(expected)
  })
})

it('sunum senaryosundaki tam ödeme cümlesi ödeme sözü olarak okunur (tutar fatura tutarıyla aynı)', () => {
  const c = classifyReply('Merhaba, DNM2026004496 numaralı faturanın 60.288,00 TL tutarındaki ödemesini 23.12.2026 tarihinde havale ile yapacağız. İyi çalışmalar.', { today: '2026-12-21', open: { TRY: 60_288 } })
  expect(c.label).toBe('odeme_sozu')
  expect(c.extracted.date).toBe('2026-12-23')
  expect(c.extracted.amount).toBe(60_288)
})

describe('gündelik yazım (24.12.2026 perşembe, borç 100.000 TL)', () => {
  const read = (t: string) => {
    const r = classifyReply(t, { today: '2026-12-24', open: { TRY: 100_000 } })
    return [r.label, r.extracted.date, r.extracted.amount]
  }
  it.each<[string, string, string?, number?]>([
    // Aşama 0, bulgu 11: olumsuz cümle söz değildir
    ['cuma günü ödeyemeyeceğim', 'belirsiz'],
    ['Cuma günü ödeme yapamayız', 'belirsiz'],
    ['pazartesi yatıramam', 'belirsiz'],
    ['bu ay ödememiz mümkün değil', 'belirsiz'],
    ['Cuma günü göndermeyeceğiz', 'belirsiz'],
    ['cuma günü ödeyemeyeceğim pazartesi öderim', 'odeme_sozu', '2026-12-28'],
    ['Bu hafta ödeyemem ama haftaya cuma yatırırım', 'odeme_sozu', '2027-01-01'],
    ['Şu an param yok, ay sonunda hallederim', 'odeme_sozu', '2026-12-31'],
    ['Cuma değil pazartesi yatıracağız', 'odeme_sozu', '2026-12-28'],
    // bulgu 12: gündelik ve Türkçe harfsiz yazım
    ['Cuma günü yatırırım', 'odeme_sozu', '2026-12-25'],
    ['yarin gonderirim', 'odeme_sozu', '2026-12-25'],
    ['YARIN GÖNDERİRİM', 'odeme_sozu', '2026-12-25'],
    ['sali gunu odicem abi', 'odeme_sozu', '2026-12-29'],
    ['çarşambaya yatırıcam', 'odeme_sozu', '2026-12-30'],
    ['pazartesiye hesabınızda olur', 'odeme_sozu', '2026-12-28'],
    ['Cuma inşallah abi', 'odeme_sozu', '2026-12-25'],
    ['hallederiz', 'odeme_sozu'],
    ['Haftaya cuma ödesek olur mu?', 'odeme_sozu', '2027-01-01'],
    ['10 güne atarım', 'odeme_sozu', '2027-01-03'],
    ['ocak sonunda kapatırız', 'odeme_sozu', '2027-01-31'],
    ["önümüzdeki ayın 5'inde öderim", 'odeme_sozu', '2027-01-05'],
    ['15.11.2026 vadeli faturayı 28.12 de ödeyeceğiz', 'odeme_sozu', '2026-12-28'],
    ['Ödemenizi salı günü yapacağız', 'odeme_sozu', '2026-12-29'],
    ['kdv dahil hepsini yarın atarım', 'odeme_sozu', '2026-12-25'],
    ['İşler bozuk, cuma öderim', 'odeme_sozu', '2026-12-25'],
    ['İtirazımız yok, cuma öderiz', 'odeme_sozu', '2026-12-25'],
    ['Kalanını cuma kapatırım', 'odeme_sozu', '2026-12-25'],
    // kısmi
    ['cuma 5000 atarım', 'kismi_odeme', '2026-12-25', 5000],
    ['yarın 15 bin 500 lira yollarım', 'kismi_odeme', '2026-12-25', 15_500],
    ['yarın on beş bin gönderirim', 'kismi_odeme', '2026-12-25', 15_000],
    ['Yarısını cuma, kalanını ayın sonunda öderim', 'kismi_odeme', '2026-12-25', 50_000],
    ['bir kısmını salı yatırırım', 'kismi_odeme', '2026-12-29'],
    ['5000 cuma, 3000 pazartesi atarım', 'kismi_odeme', '2026-12-25', 5000],
    // ödedim diyor
    ['Dün ödedik, dekont ekte', 'odendi'],
    ['parayı yatırdım', 'odendi'],
    ['Dekontu gönderirim birazdan', 'odendi'],
    // itiraz
    ['ezik geldi 12 koli', 'itiraz'],
    ['Malların yarısı bozuk çıktı, ödeme yapmayacağız', 'itiraz'],
    // belirsiz
    ['Cuma günü bakarız', 'belirsiz'],
    ['Ödemeyle ilgili cuma dönüş yapacağız', 'belirsiz'],
    ['Salih beye sorun', 'belirsiz'],
    ['Tamam', 'belirsiz'],
    ['', 'belirsiz'],
  ])('%s → %s %s %s', (t, label, date, amount) => expect(read(t)).toEqual([label, date, amount]))

  it('geçersiz takvim gününü uydurmaz, kısa ayda son günü alır', () => {
    expect(extractDate('31.02.2027 öderim', '2026-12-24')).toBeUndefined()
    expect(extractDate("ayın 31'inde", '2027-02-10')?.date).toBe('2027-02-28')
  })
  it('dövizi tanır', () => {
    expect(extractAmount('1.500 dolar gönderirim')).toMatchObject({ amount: 1500, currency: 'USD' })
    expect(extractAmount('€250')).toMatchObject({ amount: 250, currency: 'EUR' })
  })
  it('adedi, telefonu ve yılı tutar sanmaz', () => {
    for (const t of ['1200 adet yarın öderim', '0532 000 10 01 arayın yarın öderim', '2026 borcunu yarın öderim']) expect(read(t)[2]).toBeUndefined()
  })
  it('iki gün ve şartı bildirir', () => {
    const notes = (t: string) => classifyReply(t, { today: '2026-12-24' }).notes.join(' ')
    expect(notes('Yarısını cuma, kalanını pazartesi öderim')).toContain('ilki alındı')
    expect(notes('Tahsilat gelirse cuma öderim')).toContain('şarta')
    expect(notes('Cuma ödeyemem')).toContain('Ödeyemeyeceğini')
  })
})
