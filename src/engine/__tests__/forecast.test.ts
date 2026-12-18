import { describe, expect, it } from 'vitest'
import { cashForecast, type CustomerBehavior } from '../forecast'
import type { Cheque, PaymentPromise } from '../../types'
import { inv, TODAY } from './helpers'

const behavior = new Map<string, CustomerBehavior>([['c1', { avgDelayDays: 5, segment: 'A', promiseKeepRate: 0.8 }]])

describe('nakit tahmini', () => {
  it('açık faturayı vade + ortalama gecikme gününe, segment olasılığıyla koyar', () => {
    const r = cashForecast({ invoices: [inv({ issueDate: '2026-11-20', dueDate: '2026-12-20', amount: 1000 })], promises: [], cheques: [], behavior, today: TODAY })
    const item = r.items[0]
    expect(item.date).toBe('2026-12-25')
    expect(item.expected).toBe(950)
    expect(r.total).toBe(950)
    expect(r.days).toHaveLength(30)
  })

  it('ödeme sözü olan faturayı söz tarihine ve söz tutma oranıyla taşır', () => {
    const i = inv({ issueDate: '2026-10-01', dueDate: '2026-11-01', amount: 1000 })
    const p: PaymentPromise = { id: 'p1', customerId: 'c1', invoiceIds: [i.id], promisedDate: '2026-12-22', amount: 1000, createdAt: '2026-12-15T10:00:00', source: 'phone', status: 'bekliyor', createdBy: 'u2' }
    const r = cashForecast({ invoices: [i], promises: [p], cheques: [], behavior, today: TODAY })
    expect(r.items).toHaveLength(1)
    expect(r.items[0]).toMatchObject({ source: 'soz', date: '2026-12-22', expected: 800 })
  })

  it('portföydeki çeki vade gününe ekler, ufuk dışındakileri almaz', () => {
    const cek = (id: string, dueDate: string): Cheque => ({ id, kind: 'cek', no: '1', customerId: 'c1', drawer: 'x', amount: 2000, issueDate: '2026-11-01', dueDate, status: 'portfoyde', invoiceIds: [] })
    const r = cashForecast({ invoices: [], promises: [], cheques: [cek('a', '2026-12-28'), cek('b', '2027-03-01')], behavior, today: TODAY })
    expect(r.bySource.cek).toBe(1940)
    expect(r.items).toHaveLength(1)
  })
})
