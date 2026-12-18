import { describe, expect, it } from 'vitest'
import { delayByCustomer, forecastAccuracy, monthlySeries } from '../reports'
import { customer, inv, pay, TODAY } from './helpers'

describe('monthlySeries', () => {
  it('ayları sırayla üretir, son ay kısmi işaretlenir ve ay içindeki tahsilatı sayar', () => {
    const invoices = [inv({ id: 'a', issueDate: '2026-11-05', dueDate: '2026-12-05', amount: 1000, payments: [pay('2026-12-10', 400)] })]
    const rows = monthlySeries(invoices, TODAY, 3)
    expect(rows.map((r) => r.month)).toEqual(['2026-10', '2026-11', '2026-12'])
    expect(rows[2].partial).toBe(true)
    expect(rows[2].label.endsWith('*')).toBe(true)
    expect(rows[1].invoiced).toBe(1000)
    expect(rows[2].collected).toBe(400)
  })
})

describe('delayByCustomer', () => {
  it('ödeme geçmişi olmayanları dışarıda bırakır ve gecikmeye göre sıralar', () => {
    const c1 = { ...customer, id: 'c1', shortName: 'Bir' }
    const c2 = { ...customer, id: 'c2', shortName: 'İki' }
    const c3 = { ...customer, id: 'c3', shortName: 'Üç' }
    const rows = delayByCustomer([c1, c2, c3], [
      inv({ id: 'x', issueDate: '2026-10-01', customerId: 'c1', dueDate: '2026-11-01', amount: 100, payments: [pay('2026-11-11', 100)] }),
      inv({ id: 'y', issueDate: '2026-10-01', customerId: 'c2', dueDate: '2026-11-01', amount: 100, payments: [pay('2026-12-01', 100)] }),
      inv({ id: 'z', issueDate: '2026-10-01', customerId: 'c3', dueDate: '2026-11-01', amount: 100 }),
    ])
    expect(rows.map((r) => [r.name, r.avgDelay])).toEqual([['İki', 30], ['Bir', 10]])
  })
})

describe('forecastAccuracy', () => {
  it('ortalama mutlak sapmayı hesaplar', () => {
    const { mape, rows } = forecastAccuracy([{ month: '2026-10', forecast: 110, actual: 100 }, { month: '2026-11', forecast: 80, actual: 100 }])
    expect(rows[0].errorPct).toBe(10)
    expect(mape).toBe(15)
  })
})
