import { describe, expect, it } from 'vitest'
import { evaluatePromise } from '../promises'
import type { PaymentPromise } from '../../types'
import { inv, pay, TODAY } from './helpers'

const promise = (p: Partial<PaymentPromise>): PaymentPromise => ({
  id: 'p', customerId: 'c1', invoiceIds: [], promisedDate: '2026-12-15', amount: 1000, createdAt: '2026-12-10T10:00:00', source: 'phone', status: 'bekliyor', createdBy: 'u1', ...p,
})

describe('ödeme sözü değerlendirme', () => {
  it('sözden sonra tahsilat geldiyse tutuldu', () => {
    const i = inv({ issueDate: '2026-10-01', dueDate: '2026-11-01', amount: 1000, payments: [pay('2026-12-15', 1000)] })
    expect(evaluatePromise(promise({ invoiceIds: [i.id] }), [i], TODAY)).toBe('tutuldu')
  })

  it('tarih geçtiyse ve tahsilat yoksa bozuldu', () => {
    const i = inv({ issueDate: '2026-10-01', dueDate: '2026-11-01', amount: 1000 })
    expect(evaluatePromise(promise({ invoiceIds: [i.id] }), [i], TODAY)).toBe('bozuldu')
  })

  it('söz günü bekler, ertesi gün bozuldu sayar', () => {
    const i = inv({ issueDate: '2026-10-01', dueDate: '2026-11-01', amount: 1000 })
    expect(evaluatePromise(promise({ invoiceIds: [i.id], promisedDate: TODAY }), [i], TODAY)).toBe('bekliyor')
    expect(evaluatePromise(promise({ invoiceIds: [i.id], promisedDate: '2026-12-17' }), [i], TODAY)).toBe('bozuldu')
  })
})
