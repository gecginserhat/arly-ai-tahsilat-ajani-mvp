import { describe, expect, it } from 'vitest'
import { canTransition, chequeFlags, chequeWeeks } from '../cheques'
import type { Cheque } from '../../types'
import { TODAY } from './helpers'

const cheque = (over: Partial<Cheque> = {}): Cheque => ({
  id: 'c1', kind: 'cek', no: '1234567', customerId: 'm1', drawer: 'Örnek Gıda A.Ş.', amount: 50_000,
  issueDate: '2026-11-01', dueDate: '2026-12-20', status: 'portfoyde', invoiceIds: ['i1'], ...over,
})
const ctx = { today: TODAY, customerName: 'Örnek Gıda A.Ş.', bouncedCount: 0 }

describe('çek/senet durum geçişleri', () => {
  it('portföydeki çek bankaya verilebilir, tahsil edilen geri dönemez', () => {
    expect(canTransition('portfoyde', 'tahsilde')).toBe(true)
    expect(canTransition('tahsil_edildi', 'portfoyde')).toBe(false)
    expect(canTransition('karsiliksiz', 'protestolu')).toBe(true)
  })
})

describe('chequeFlags', () => {
  it('vadesi 2 gün sonra olan portföy çeki için "tahsile verin" uyarısı', () => {
    const f = chequeFlags(cheque(), ctx)
    expect(f.map((x) => x.code)).toEqual(['bankaya_ver'])
  })
  it('vadesi geçmiş ama portföyde kalmış çek kritik', () => {
    expect(chequeFlags(cheque({ dueDate: '2026-12-10' }), ctx)[0]).toMatchObject({ code: 'vadesi_gecti', level: 'kritik' })
  })
  it('ciro ile gelen ve sorunlu geçmişi olan müşterinin çeki işaretlenir', () => {
    const f = chequeFlags(cheque({ dueDate: '2027-01-30', drawer: 'Başka Ticaret Ltd.' }), { ...ctx, bouncedCount: 1 })
    expect(f.map((x) => x.code).sort()).toEqual(['cirolu', 'riskli_kesideci'])
  })
  it('unvan büyük/küçük harf ve Türkçe karakter farkını yok sayar', () => {
    expect(chequeFlags(cheque({ dueDate: '2027-01-30', drawer: 'ÖRNEK GIDA A.Ş.' }), ctx)).toEqual([])
  })
})

describe('chequeWeeks', () => {
  it('aktif evrakı haftalara böler, tahsil edilenleri saymaz', () => {
    const weeks = chequeWeeks(
      [cheque(), cheque({ id: 'c2', dueDate: '2026-12-29', amount: 10_000 }), cheque({ id: 'c3', status: 'tahsil_edildi' }), cheque({ id: 'c4', dueDate: '2026-12-01' })],
      TODAY,
      4,
    )
    expect(weeks[0].start).toBe('2026-12-14') // Pazartesi
    expect(weeks[0].count).toBe(2) // c1 (20 Aralık Pazar) + vadesi geçmiş c4
    expect(weeks[2].total).toBe(10_000)
  })
})
