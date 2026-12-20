import { describe, expect, it } from 'vitest'
import { generateDemoData } from '../../data/seed'
import { agentImpact } from '../impact'
import type { Draft } from '../../types'

const draft = (p: Partial<Draft>): Draft => ({ id: 'd', customerId: 'c', invoiceIds: [], channel: 'email', tone: 'net', body: 'Merhaba', createdAt: '2026-12-18T10:00:00', reason: '', status: 'bekliyor', ...p })

describe('Arly katkı ölçümleri', () => {
  it('düzenlenmeden onay oranı ve güvenlik sayıları', () => {
    const m = agentImpact({
      drafts: [
        draft({ id: '1', status: 'onaylandi' }),
        draft({ id: '2', status: 'planlandi' }),
        draft({ id: '3', status: 'onaylandi', edited: true }),
        draft({ id: '4', status: 'reddedildi', body: 'Aksi halde icra takibi başlatılacaktır.' }),
        draft({ id: '5', status: 'bekliyor', body: 'Dosyanız avukatımıza iletilecek.' }),
        draft({ id: '6', status: 'geri_cekildi' }),
      ],
      replies: [], promises: [], bankTransactions: [], invoices: [], customers: [],
    })
    expect(m.drafts.asIsRate).toBeCloseTo(2 / 3)
    expect(m.drafts.rejected).toBe(1)
    expect(m.safety.blockedLanguage).toBe(2)
    expect(m.safety.withdrawnAfterPayment).toBe(1)
    expect(m.safety.sentWithThreat).toBe(0)
  })

  it('veri yoksa oran üretmez (uydurma yüzde göstermez)', () => {
    const m = agentImpact({ drafts: [], replies: [], promises: [], bankTransactions: [], invoices: [], customers: [] })
    expect(m.drafts.asIsRate).toBeUndefined()
    expect(m.replies.acceptedRate).toBeUndefined()
    expect(m.bank.oneClickRate).toBeUndefined()
  })

  it('örnek veride gönderilmiş hiçbir mesajda baskı dili yok', () => {
    const d = generateDemoData()
    const m = agentImpact(d)
    expect(m.safety.sentWithThreat).toBe(0)
    expect(m.bank.pending).toBeGreaterThan(0)
  })
})
