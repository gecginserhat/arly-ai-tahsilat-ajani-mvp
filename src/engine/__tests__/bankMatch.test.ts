import { describe, expect, it } from 'vitest'
import { allocatePayment, matchLevel, suggestMatches } from '../bankMatch'
import type { BankTransaction, Customer } from '../../types'
import { customer, inv, pay } from './helpers'

const other: Customer = { ...customer, id: 'c2', name: 'Yıldız Mobilya Ltd. Şti.', shortName: 'Yıldız Mobilya' }
const tx = (p: Partial<BankTransaction>): BankTransaction => ({
  id: 't1', date: '2026-12-17', amount: 0, description: '', senderName: '', bank: 'Halkbank', matchedInvoiceIds: [], status: 'eslesmedi', ...p,
})

describe('banka eşleştirme', () => {
  const i1 = inv({ issueDate: '2026-11-01', dueDate: '2026-12-01', amount: 12_000 })
  const i2 = inv({ issueDate: '2026-11-10', dueDate: '2026-12-10', amount: 8_000 })
  const i3 = inv({ customerId: 'c2', issueDate: '2026-11-10', dueDate: '2026-12-10', amount: 12_000 })
  const invoices = [i1, i2, i3]
  const customers = [customer, other]

  it('fatura no + tutar + unvan → yüksek güven', () => {
    const [best] = suggestMatches(tx({ amount: 12_000, senderName: 'DENEME AMBALAJ GIDA SAN TIC AS', description: `FT ${i1.no} ODEMESI` }), invoices, customers)
    expect(best.invoiceIds).toEqual([i1.id])
    expect(matchLevel(best.confidence)).toBe('yuksek')
  })

  it('aynı tutarlı iki faturadan unvanı benzeyeni öne alır', () => {
    const [best] = suggestMatches(tx({ amount: 12_000, senderName: 'YILDIZ MOBILYA LTD', description: 'ODEME' }), invoices, customers)
    expect(best.customerId).toBe('c2')
  })

  it('birden çok faturanın toplamını tanır', () => {
    const list = suggestMatches(tx({ amount: 20_000, senderName: 'DENEME GIDA', description: 'FATURA ODEMELERI' }), invoices, customers)
    expect(list.some((c) => c.invoiceIds.length === 2 && c.invoiceIds.includes(i1.id) && c.invoiceIds.includes(i2.id))).toBe(true)
  })

  it('açıklamasız havale için öneri üretmez ya da düşük güven verir', () => {
    const list = suggestMatches(tx({ amount: 777, senderName: 'Z. KAYA', description: 'HAVALE' }), invoices, customers)
    expect(list.every((c) => matchLevel(c.confidence) === 'dusuk')).toBe(true)
  })

  it('tutarı en eski vadeli faturadan başlayarak dağıtır', () => {
    const a = inv({ issueDate: '2026-10-01', dueDate: '2026-11-01', amount: 1000, payments: [pay('2026-11-05', 400)] })
    const b = inv({ issueDate: '2026-10-15', dueDate: '2026-11-15', amount: 1000 })
    expect(allocatePayment(1000, [b, a])).toEqual([
      { invoiceId: a.id, amount: 600 },
      { invoiceId: b.id, amount: 400 },
    ])
  })
})
