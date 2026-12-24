import { describe, expect, it } from 'vitest'
import type { Tone } from '../../types'
import { riskyLanguage } from '../compliance'
import { DEFAULT_TEMPLATES, generateMessage, renderTemplate, type MessageContext } from '../templates'
import { customer, inv, TODAY } from './helpers'

const ctx = (invoices: MessageContext['invoices'], rest: Partial<MessageContext> = {}): MessageContext => ({ customer, invoices, today: TODAY, sender: 'Ali\nÖrnek Ticaret', ...rest })
const i1 = inv({ issueDate: '2026-09-01', dueDate: '2026-10-01', amount: 50_000 })
const i2 = inv({ issueDate: '2026-09-20', dueDate: '2026-10-20', amount: 32_923.36 })
const TONES: Tone[] = ['nazik', 'net', 'resmi']

describe('mesaj metni', () => {
  it('yer tutucuları doldurur, bilinmeyenleri bırakır', () => {
    expect(renderTemplate('Merhaba {musteri}, {x}', { musteri: 'Ayşe' })).toBe('Merhaba Ayşe, {x}')
  })
  it('gecikmiş faturada tutarı, vadeyi ve gün sayısını yazar', () => {
    const m = generateMessage(ctx([inv({ issueDate: '', dueDate: '2026-12-08', amount: 12_500, no: 'F-1' })]), 'net')
    expect(m.body).toContain('F-1 numaralı faturanıza ait 12.500,00 TL 10 gündür ödenmedi. Vadesi 08.12.2026 idi.')
    expect(m.body).toMatch(/Ali\nÖrnek Ticaret$/)
  })
  it('birden çok faturayı kendi tutarıyla satır satır yazar', () => {
    for (const tone of TONES) {
      const { body } = generateMessage(ctx([i2, i1]), tone)
      expect(body).toContain(`• ${i1.no}, vade 01.10.2026, 50.000,00 TL\n• ${i2.no}, vade 20.10.2026, 32.923,36 TL`)
      expect(body).toContain('Toplam 82.923,36 TL')
    }
  })
  it('dövizi TL ile toplamaz', () => {
    expect(generateMessage(ctx([{ ...i1, currency: 'USD' }, i2]), 'nazik').body).toContain('Toplam 50.000,00 USD ve 32.923,36 TL')
  })
  it('vadesi gelmemiş ve bugün dolan fatura için doğru metni seçer', () => {
    const due = inv({ issueDate: '', dueDate: '2026-12-21', amount: 500 })
    expect(generateMessage(ctx([due]), 'nazik').body).toContain('21.12.2026 tarihinde doluyor')
    expect(generateMessage(ctx([due], { today: '2026-12-21' }), 'nazik').body).toContain('vadesi bugün')
  })
  it('günü geçen sözü hatırlatır', () => {
    expect(generateMessage(ctx([i1], { promise: { date: '2026-12-17', amount: 20_000 } }), 'nazik').body).toContain('17.12.2026 için 20.000,00 TL ödeme konuşmuştuk')
  })
  it('uzun listeyi kısaltır, kaç fatura kaldığını yazar', () => {
    const many = Array.from({ length: 14 }, (_, n) => inv({ issueDate: '', dueDate: `2026-11-${10 + n}`, amount: 100 }))
    expect(generateMessage(ctx(many), 'net').body).toContain('• ve 4 fatura daha')
  })
  it('fatura no, imza boşken cümle bozulmaz; tehdit ve tanıtım yok; demo firması geçmez', () => {
    const bare = inv({ issueDate: '', dueDate: '2026-12-01', amount: 100, no: '' })
    for (const tone of TONES) for (const invoices of [[bare], [bare, { ...bare, id: 'x' }]]) for (const promise of [undefined, { date: '2026-12-10', amount: 5 }]) {
      const { body, subject } = generateMessage(ctx(invoices, { sender: '', promise }), tone)
      expect(body + subject).not.toMatch(/\{|undefined| ,|  |• ,|\n{3}|\s$/)
      expect(riskyLanguage(body)).toEqual({ threats: [], promos: [], legal: false })
    }
    expect(JSON.stringify(DEFAULT_TEMPLATES)).not.toMatch(/Ambalaj|IBAN/)
  })
})
