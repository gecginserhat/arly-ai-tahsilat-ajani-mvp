import { describe, expect, it } from 'vitest'
import { generateMessage, renderTemplate } from '../templates'
import { customer, inv, TODAY } from './helpers'

describe('mesaj üretimi', () => {
  it('yer tutucuları doldurur, bilinmeyenleri bırakır', () => {
    expect(renderTemplate('Merhaba {yetkili}, {x}', { yetkili: 'Ayşe' })).toBe('Merhaba Ayşe, {x}')
  })

  it('gecikmiş fatura için net tonda tutar ve gün sayısı içeren metin üretir', () => {
    const i = inv({ issueDate: '2026-10-01', dueDate: '2026-12-08', amount: 12_500 })
    const m = generateMessage({ customer, invoices: [i], today: TODAY, sender: 'Tahsilat Ekibi' }, 'net', 'email')
    expect(m.body).toContain(i.no)
    expect(m.body).toContain('12.500,00 TL')
    expect(m.body).toContain('10 gündür')
    expect(m.subject).toBeDefined()
  })

  it('resmi tonda resmi yazı şablonunu kullanır', () => {
    const i = inv({ issueDate: '2026-10-01', dueDate: '2026-11-01', amount: 1000 })
    const m = generateMessage({ customer, invoices: [i], today: TODAY, sender: 'X' }, 'resmi', 'email')
    expect(m.templateId).toBe('tpl-resmi-yazi')
    expect(m.body).toMatch(/^Sayın/)
  })

  it('vadesi gelmemiş faturada vade öncesi şablonu seçer, SMS tek satır olur', () => {
    const i = inv({ issueDate: '2026-11-20', dueDate: '2026-12-21', amount: 500 })
    const m = generateMessage({ customer, invoices: [i], today: TODAY, sender: 'X' }, 'nazik', 'sms')
    expect(m.templateId).toBe('tpl-on-hatirlatma')
    expect(m.body).not.toContain('\n')
    expect(m.body.length).toBeLessThanOrEqual(300)
    expect(m.subject).toBeUndefined()
  })
})
