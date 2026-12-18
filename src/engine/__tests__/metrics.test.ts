import { describe, expect, it } from 'vitest'
import { aging, averageDelayDays, cei, dso, receivablesAt } from '../metrics'
import { invoiceStatus, openAmount } from '../invoices'
import { inv, pay, TODAY } from './helpers'

describe('fatura durumu', () => {
  it('kısmi ödenmiş gecikmiş faturanın açık bakiyesini hesaplar', () => {
    const i = inv({ issueDate: '2026-10-01', dueDate: '2026-11-01', amount: 1000, payments: [pay('2026-11-10', 400)] })
    expect(openAmount(i)).toBe(600)
    expect(invoiceStatus(i, TODAY)).toBe('gecikmis')
    expect(openAmount(i, '2026-11-05')).toBe(1000)
  })
})

describe('yaşlandırma', () => {
  it('açık bakiyeleri doğru gün aralıklarına koyar', () => {
    const list = [
      inv({ issueDate: '2026-12-01', dueDate: '2026-12-30', amount: 100 }), // vadesi gelmemiş
      inv({ issueDate: '2026-11-01', dueDate: '2026-12-08', amount: 200 }), // 10 gün
      inv({ issueDate: '2026-09-01', dueDate: '2026-11-03', amount: 300 }), // 45 gün
      inv({ issueDate: '2026-08-01', dueDate: '2026-09-29', amount: 400 }), // 80 gün
      inv({ issueDate: '2026-06-01', dueDate: '2026-07-01', amount: 500 }), // 170 gün
      inv({ issueDate: '2026-06-01', dueDate: '2026-07-01', amount: 999, payments: [pay('2026-07-01', 999)] }), // ödenmiş
    ]
    const b = aging(list, TODAY)
    expect(b.map((x) => x.amount)).toEqual([100, 200, 300, 400, 500])
    expect(b.reduce((s, x) => s + x.count, 0)).toBe(5)
  })

  it('vade günü gelen fatura henüz gecikmiş sayılmaz', () => {
    const b = aging([inv({ issueDate: '2026-11-18', dueDate: TODAY, amount: 50 })], TODAY)
    expect(b[0].amount).toBe(50)
  })
})

describe('DSO ve CEI', () => {
  it('DSO = alacak / dönem satışları × gün', () => {
    // 90 günde 900 TL satış, 300 TL alacak → 300/900×90 = 30 gün
    const list = [
      inv({ issueDate: '2026-10-01', dueDate: '2026-10-31', amount: 600, payments: [pay('2026-10-31', 600)] }),
      inv({ issueDate: '2026-12-01', dueDate: '2026-12-31', amount: 300 }),
    ]
    expect(dso(list, TODAY, 90)).toBe(30)
  })

  it('her şeyi tahsil eden dönemde CEI %100 olur', () => {
    const list = [inv({ issueDate: '2026-11-20', dueDate: '2026-12-05', amount: 500, payments: [pay('2026-12-05', 500)] })]
    expect(cei(list, '2026-11-18', TODAY)).toBe(100)
  })

  it('hiç tahsilat olmayan ve vadesi geçen dönemde CEI düşer', () => {
    const list = [
      inv({ issueDate: '2026-10-01', dueDate: '2026-11-01', amount: 1000 }),
      inv({ issueDate: '2026-11-25', dueDate: '2026-12-10', amount: 500, payments: [pay('2026-12-10', 500)] }),
    ]
    // (1000 + 500 − 1000) / (1000 + 500 − 0) = %33,33
    expect(cei(list, '2026-11-18', TODAY)).toBeCloseTo(33.33, 1)
    expect(receivablesAt(list, TODAY)).toBe(1000)
  })

  it('ortalama gecikme tahsil edilen tutarla ağırlıklandırılır', () => {
    const list = [
      inv({ issueDate: '2026-10-01', dueDate: '2026-11-01', amount: 100, payments: [pay('2026-11-11', 100)] }), // 10 gün
      inv({ issueDate: '2026-10-01', dueDate: '2026-11-01', amount: 300, payments: [pay('2026-11-01', 300)] }), // 0 gün
    ]
    expect(averageDelayDays(list)).toBe(2.5)
  })
})
