import { describe, expect, it } from 'vitest'
import { generateDemoData } from './seed'

describe('örnek veri', () => {
  const d = generateDemoData('2026-12-18')

  it('istenen hacimde veri üretir', () => {
    expect(d.team).toHaveLength(4)
    expect(d.customers).toHaveLength(24)
    expect(d.invoices.length).toBeGreaterThanOrEqual(130)
    expect(d.invoices.length).toBeLessThanOrEqual(170)
    expect(d.drafts.length).toBeGreaterThanOrEqual(5)
    expect(d.replies.length).toBeGreaterThanOrEqual(10)
    expect(d.bankTransactions.some((t) => t.status === 'eslesmedi')).toBe(true)
  })

  it('aynı gün için her seferinde aynı veriyi üretir', () => {
    expect(JSON.stringify(generateDemoData('2026-12-18'))).toBe(JSON.stringify(d))
  })

  it('tüm e-posta adresleri ayrılmış .example uzantısını kullanır', () => {
    expect([...d.customers, ...d.team].every((x) => x.email.endsWith('.example'))).toBe(true)
  })

  it('fatura numaraları benzersizdir ve hiçbir fatura fazla tahsil edilmemiştir', () => {
    expect(new Set(d.invoices.map((i) => i.no)).size).toBe(d.invoices.length)
    for (const i of d.invoices) expect(i.payments.reduce((s, p) => s + p.amount, 0)).toBeLessThanOrEqual(i.amount + 0.01)
  })
})
