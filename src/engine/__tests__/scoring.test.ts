import { describe, expect, it } from 'vitest'
import { paymentScore, scoreInputFor, segmentFor } from '../scoring'
import { customer, inv, pay, TODAY } from './helpers'

describe('ödeme skoru', () => {
  it('kusursuz müşteri 100 puan ve A segmenti alır', () => {
    const r = paymentScore({ avgDelayDays: 0, brokenPromises: 0, keptPromises: 2, utilization: 0.2, bouncedCheques: 0, maxOverdueDays: 0 })
    expect(r.score).toBe(100)
    expect(r.segment).toBe('A')
    expect(r.factors).toHaveLength(0)
  })

  it('kronik gecikme, bozulan söz ve karşılıksız çek D segmentine düşürür', () => {
    const r = paymentScore({ avgDelayDays: 45, brokenPromises: 2, keptPromises: 0, utilization: 1.2, bouncedCheques: 1, maxOverdueDays: 120 })
    expect(r.score).toBeLessThan(40)
    expect(r.segment).toBe('D')
    expect(r.factors.map((f) => f.label)).toContain('Karşılıksız çek/senet')
  })

  it('skor 0–100 aralığında kalır', () => {
    const r = paymentScore({ avgDelayDays: 999, brokenPromises: 99, keptPromises: 0, utilization: 99, bouncedCheques: 9, maxOverdueDays: 999 })
    expect(r.score).toBe(0)
  })

  it('segment eşikleri: 80 / 60 / 40', () => {
    expect([80, 79, 60, 59, 40, 39].map(segmentFor)).toEqual(['A', 'B', 'B', 'C', 'C', 'D'])
  })

  it('ham veriden skor girdilerini çıkarır', () => {
    const invoices = [
      inv({ issueDate: '2026-09-01', dueDate: '2026-10-01', amount: 1000, payments: [pay('2026-10-21', 1000)] }),
      inv({ issueDate: '2026-10-01', dueDate: '2026-11-18', amount: 60_000 }),
    ]
    const input = scoreInputFor(customer, invoices, [], [], TODAY)
    expect(input.avgDelayDays).toBe(20)
    expect(input.utilization).toBe(0.6)
    expect(input.maxOverdueDays).toBe(30)
  })
})
