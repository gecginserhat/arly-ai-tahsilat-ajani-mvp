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

describe('çok faturalı taslaklar ve gönderim günü', () => {
  const i1 = inv({ issueDate: '2026-09-01', dueDate: '2026-10-01', amount: 50_000 })
  const i2 = inv({ issueDate: '2026-09-20', dueDate: '2026-10-20', amount: 32_923.36 })

  it('resmi talepte her fatura numarası ve kendi tutarı ayrı satırda yazar', () => {
    const m = generateMessage({ customer, invoices: [i1, i2], today: TODAY, sender: 'X' }, 'resmi', 'email')
    expect(m.templateId).toBe('tpl-resmi-coklu')
    expect(m.body).toContain(`${i1.no} · vade 01.10.2026 · 50.000,00 TL`)
    expect(m.body).toContain(`${i2.no} · vade 20.10.2026 · 32.923,36 TL`)
    expect(m.body).toContain('toplam 82.923,36 TL')
    expect(m.body).not.toMatch(new RegExp(`${i1.no} numaralı faturaya ait 82\\.923`))
  })

  it('net tonda satır içi listede tutarları yazar', () => {
    const m = generateMessage({ customer, invoices: [i1, i2], today: TODAY, sender: 'X' }, 'net', 'whatsapp')
    expect(m.body).toContain(`${i1.no} (50.000,00 TL), ${i2.no} (32.923,36 TL)`)
  })

  it('tek faturalık şablon seçilse bile çok faturada listeyi yazan şablona geçer', () => {
    const m = generateMessage({ customer, invoices: [i1, i2], today: TODAY, sender: 'X' }, 'net', 'whatsapp', undefined, 'tpl-gecikme-net')
    expect(m.templateId).toBe('tpl-coklu-net')
  })

  it('metin gönderim gününe göre yazılır', () => {
    const due = inv({ issueDate: '2026-11-20', dueDate: '2026-12-21', amount: 500 })
    const today = generateMessage({ customer, invoices: [due], today: TODAY, sender: 'X' }, 'nazik', 'whatsapp')
    const onSendDay = generateMessage({ customer, invoices: [due], today: '2026-12-21', sender: 'X' }, 'nazik', 'whatsapp')
    expect(today.body).toContain('21.12.2026 tarihinde doluyor')
    expect(onSendDay.body).toContain('vadesi bugün')
    const late = generateMessage({ customer, invoices: [i2], today: '2026-12-22', sender: 'X' }, 'net', 'whatsapp')
    expect(late.body).toContain('63 gündür açık')
  })
})

it('nazik tonda gecikmiş tek faturaya "vadesi bugün" yazılmaz', () => {
  const i = inv({ issueDate: '2026-11-01', dueDate: '2026-12-17', amount: 900 })
  const m = generateMessage({ customer, invoices: [i], today: TODAY, sender: 'X' }, 'nazik', 'whatsapp')
  expect(m.body).not.toContain('vadesi bugün')
  expect(m.body).toContain('1 gündür açık')
})
