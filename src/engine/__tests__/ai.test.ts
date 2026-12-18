import { describe, expect, it } from 'vitest'
import { buildDraftPrompt, CLASSIFY_SCHEMA, factCheckDraft, toClassification, toDraft } from '../ai'
import { customer, inv, TODAY } from './helpers'

const input = { body: 'Faturanın yarısını cuma günü ödeyeceğiz, kalanı ay sonunda.', today: TODAY, customerName: 'Test A.Ş.', openAmount: 10_000, invoiceNos: ['EA2026000123'] }

describe('yapay zekâ çıktısının denetimi — sınıflandırma', () => {
  it('geçerli çıktıyı uygulamanın yapısına çevirir ve motoru yapay_zeka olarak işaretler', () => {
    const r = toClassification({ label: 'kismi_odeme', confidence: 0.91, date: '2026-12-25', amount: null, fraction: 0.5, disputeReason: null, keywords: ['yarısını', 'cuma'], rationale: 'Tutarın yarısı için tarih verilmiş.' }, input)!
    expect(r.engine).toBe('yapay_zeka')
    expect(r.label).toBe('kismi_odeme')
    expect(r.extracted.date).toBe('2026-12-25')
    expect(r.extracted.amount).toBe(5000) // orandan açık bakiye üzerinden hesaplanır
    expect(r.suggestedAction).toContain('Kısmi ödeme')
  })

  it('geçersiz tarihi, mesajda geçmeyen anahtar kelimeyi ve aralık dışı güveni düzeltir', () => {
    const r = toClassification({ label: 'odeme_sozu', confidence: 7, date: '2026-02-30', amount: -5, fraction: null, disputeReason: 'kalite', keywords: ['cuma', 'icra takibi'], rationale: '' }, input)!
    expect(r.extracted.date).toBeUndefined()
    expect(r.extracted.amount).toBeUndefined()
    expect(r.extracted.disputeReason).toBeUndefined() // itiraz değilse neden yazılmaz
    expect(r.keywords).toEqual(['cuma'])
    expect(r.confidence).toBeLessThanOrEqual(0.99)
  })

  it('tanımsız etiket ya da bozuk çıktıda undefined döner (kural tabanlı sonuç kalır)', () => {
    expect(toClassification({ label: 'odeme_yok' }, input)).toBeUndefined()
    expect(toClassification(null, input)).toBeUndefined()
    expect(toClassification('metin', input)).toBeUndefined()
  })

  it('şema tüm alanları zorunlu tutar ve fazladan alana izin vermez', () => {
    expect(CLASSIFY_SCHEMA.additionalProperties).toBe(false)
    expect([...CLASSIFY_SCHEMA.required].sort()).toEqual(Object.keys(CLASSIFY_SCHEMA.properties).sort())
  })
})

describe('yapay zekâ çıktısının denetimi — taslak', () => {
  const i1 = inv({ issueDate: '2026-10-01', dueDate: '2026-12-08', amount: 12_500 })
  const i2 = inv({ issueDate: '2026-10-05', dueDate: '2026-12-10', amount: 2_500 })
  const ctx = { customer, invoices: [i1, i2], today: TODAY, sender: 'Deneme Ambalaj Tahsilat Ekibi' }

  it('istem gerçek fatura numaralarını, toplamı ve imzayı içerir', () => {
    const p = buildDraftPrompt(ctx, 'net', 'email', 'referans')
    expect(p).toContain(i1.no)
    expect(p).toContain(i2.no)
    expect(p).toContain('15.000,00 TL')
    expect(p).toContain('10 gün gecikmiş')
    expect(p).toContain(ctx.sender)
  })

  it('doğru taslakta uyarı üretmez', () => {
    const body = `Sayın yetkili, ${i1.no} ve ${i2.no} numaralı faturalarınızın toplam 15.000,00 TL tutarı vadesini geçmiştir. Ödeme planınızı paylaşır mısınız?\n\n${ctx.sender}`
    expect(factCheckDraft(body, ctx)).toEqual([])
  })

  it('eksik fatura numarasını, uydurma tutarı ve eksik imzayı yakalar', () => {
    const notes = factCheckDraft(`${i1.no} için 15.000,00 TL ödemeniz ve 750 TL gecikme bedeli bekleniyor.`, ctx)
    expect(notes.some((n) => n.includes(i2.no))).toBe(true)
    expect(notes.some((n) => n.includes('750,00 TL'))).toBe(true)
    expect(notes.some((n) => n.includes('imza'))).toBe(true)
  })

  it('toplam tutar hiç geçmiyorsa uyarır', () => {
    const notes = factCheckDraft(`${i1.no}, ${i2.no} için ödemenizi bekliyoruz. ${ctx.sender}`, ctx)
    expect(notes.some((n) => n.startsWith('Toplam tutar'))).toBe(true)
  })

  it('SMS taslağını tek satıra indirir, konu satırını e-posta dışında atar', () => {
    const d = toDraft({ subject: 'Konu', body: `Merhaba,\n${i1.no} ${i2.no} toplam 15.000,00 TL.\n${ctx.sender}` }, ctx, 'sms')!
    expect(d.subject).toBeUndefined()
    expect(d.body).not.toContain('\n')
    expect(d.notes).toEqual([])
    expect(toDraft({ subject: null, body: 'kısa' }, ctx, 'email')).toBeUndefined()
  })
})
