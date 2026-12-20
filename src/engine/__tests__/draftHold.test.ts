import { describe, expect, it } from 'vitest'
import { generateDemoData } from '../../data/seed'
import { draftHold } from '../dunning'
import type { InboundReply, PaymentPromise, Task } from '../../types'

const TODAY = '2026-12-18'
const promise = (promisedDate: string, status: PaymentPromise['status'] = 'bekliyor'): PaymentPromise => ({
  id: 'p', customerId: 'c1', invoiceIds: ['i1'], promisedDate, amount: 100, createdAt: '2026-12-10T10:00:00', source: 'phone', status, createdBy: 'u1',
})
const reply = (label: InboundReply['agent']['label'], handled = false, userLabel?: InboundReply['agent']['label']): InboundReply => ({
  id: 'r', customerId: 'c1', channel: 'email', receivedAt: '2026-12-17T10:00:00', body: '…', invoiceIds: [], handled, userLabel,
  agent: { label, confidence: 0.8, extracted: {}, keywords: [], suggestedAction: '', engine: 'kural' },
})
const ctx = (p: Partial<Parameters<typeof draftHold>[1]> = {}) => ({ promises: [], replies: [], today: TODAY, ...p })

describe('taslak bekletme kuralı', () => {
  it('bugünkü ya da ileri tarihli bekleyen söz varsa bekletir', () => {
    expect(draftHold('c1', ctx({ promises: [promise(TODAY)] }))?.code).toBe('aktif_soz')
    expect(draftHold('c1', ctx({ promises: [promise('2026-12-27')] }))?.code).toBe('aktif_soz')
  })
  it('tarihi geçmiş ya da sonuçlanmış söz bekletmez', () => {
    expect(draftHold('c1', ctx({ promises: [promise('2026-12-17')] }))).toBeUndefined()
    expect(draftHold('c1', ctx({ promises: [promise('2026-12-27', 'tutuldu')] }))).toBeUndefined()
  })
  it('açık bilgi isteği (cevap ya da mutabakat görevi) bekletir', () => {
    expect(draftHold('c1', ctx({ replies: [reply('bilgi_istegi')] }))?.code).toBe('bilgi_istegi')
    expect(draftHold('c1', ctx({ replies: [reply('belirsiz', false, 'bilgi_istegi')] }))?.code).toBe('bilgi_istegi')
    const task: Task = { id: 't', type: 'mutabakat', customerId: 'c1', title: 'Mutabakat gönder', dueDate: TODAY, assigneeId: 'u1', status: 'acik', createdAt: TODAY, source: 'x' }
    expect(draftHold('c1', ctx({ tasks: [task] }))?.code).toBe('bilgi_istegi')
    expect(draftHold('c1', ctx({ tasks: [{ ...task, status: 'tamamlandi' }] }))).toBeUndefined()
  })
  it('işlenmemiş cevap bekletir, işlenmiş cevap bekletmez', () => {
    expect(draftHold('c1', ctx({ replies: [reply('belirsiz')] }))?.code).toBe('cevap_bekliyor')
    expect(draftHold('c1', ctx({ replies: [reply('belirsiz', true)] }))).toBeUndefined()
  })
  it('başka müşterinin kaydı etkilemez', () => {
    expect(draftHold('c2', ctx({ promises: [promise(TODAY)], replies: [reply('itiraz')] }))).toBeUndefined()
  })
})

describe('örnek veri kurala uyar', () => {
  it('onay kuyruğundaki hiçbir taslağın müşterisi bekletme durumunda değil', () => {
    const d = generateDemoData()
    const today = new Date()
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    const pending = d.drafts.filter((x) => x.status === 'bekliyor')
    expect(pending.length).toBeGreaterThan(3)
    for (const x of pending) expect(draftHold(x.customerId, { promises: d.promises, replies: d.replies, tasks: d.tasks, today: iso })).toBeUndefined()
    const names = pending.map((x) => d.customers.find((c) => c.id === x.customerId)!.shortName)
    expect(names).not.toContain('Çamlık Havlu')
    expect(names).not.toContain('Gaziemir Yedek Parça')
    expect(names).not.toContain('Ödemiş Yayla')
  })
})

describe('örnek veride itiraz tarihleri', () => {
  it('itiraz cevabı olan müşterinin açık itirazı, mesajın günü açılmıştır', () => {
    const d = generateDemoData()
    const itirazReplies = d.replies.filter((r) => (r.userLabel ?? r.agent.label) === 'itiraz')
    expect(itirazReplies.length).toBeGreaterThan(1)
    for (const r of itirazReplies) {
      const dispute = d.disputes.find((x) => x.customerId === r.customerId && x.status !== 'cozuldu' && x.invoiceId === r.invoiceIds[0])
      expect(dispute, d.customers.find((c) => c.id === r.customerId)!.shortName).toBeDefined()
      expect(dispute!.openedAt).toBe(r.receivedAt.slice(0, 10))
    }
  })
})
