import { describe, expect, it } from 'vitest'
import { isEmail, normalizePhone } from '../phone'

describe('telefon', () => {
  it.each(['0532 000 10 01', '5320001001', '+90 532 000 10 01', '0090 532 000 1001', '905320001001', '(0532) 000-10-01', '+90 (0) 532 000 10 01', 'Tel: 0532.000.10.01'])('%s', (raw) =>
    expect(normalizePhone(raw)).toMatchObject({ ok: true, digits: '905320001001', display: '+90 532 000 10 01' }))
  it('yurt dışı numarasını ülke koduyla alır', () => {
    expect(normalizePhone('+49 1512 3456789')).toMatchObject({ ok: true, digits: '4915123456789' })
    expect(normalizePhone('0049 1512 3456789')).toMatchObject({ ok: true, digits: '4915123456789' })
  })
  it('iki numaradan cep olanı seçer ve söyler', () => {
    expect(normalizePhone('0212 000 10 01 / 0532 000 10 01')).toMatchObject({ ok: true, digits: '905320001001', note: expect.stringContaining('birden çok') })
  })
  it.each([
    ['', 'yok'], ['0212 000 10 01', 'sabit hat'], ['0532 000 10', 'eksik hane'], ['0532 000 10 011', 'fazla hane'],
    ['0832 000 10 01', 'cep numarası değil'], ['yok', 'okunamadı'], ['5,32E+09', 'okunamadı'], ['+49 15', 'hane sayısı'],
  ])('geçersiz "%s": sebebini yazar', (raw, why) => {
    const p = normalizePhone(raw)
    expect(p.ok ? '' : p.reason).toContain(why)
  })
  it('e-posta', () => {
    expect(isEmail('a@ornek.example')).toBe(true)
    for (const x of ['', 'a@b', 'a b@c.com', 'a@b.com,c@d.com']) expect(isEmail(x)).toBe(false)
  })
})
