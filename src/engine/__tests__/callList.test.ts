import { describe, expect, it } from 'vitest'
import { sampleDay } from '../../samples/day'
import type { Dispute, Invoice, Message, PaymentPromise } from '../../types'
import { buildCallList, type CallListInput } from '../callList'
import type { Currency } from '../importer'

const today = '2026-12-24'
const I = (customerId: string, dueDate: string, amount: number, extra: Partial<Invoice & { currency: Currency }> = {}) =>
  ({ id: `${customerId}-${dueDate}`, no: '', customerId, issueDate: '', dueDate, amount, description: '', payments: [], ...extra })
const promise = (p: Partial<PaymentPromise>): PaymentPromise =>
  ({ id: 's', customerId: 'A', invoiceIds: ['A-2026-12-01'], promisedDate: today, amount: 100, createdAt: '2026-12-15T10:00:00', source: 'whatsapp', status: 'bekliyor', createdBy: '', ...p })
const msg = (at: string, direction: Message['direction'] = 'giden'): Message => ({ id: at, customerId: 'A', invoiceIds: [], direction, channel: 'whatsapp', at, body: '' })
const dispute = (invoiceId: string): Dispute => ({ id: 'd', customerId: 'A', invoiceId, reason: 'kalite', amount: 1, description: '', ownerId: '', status: 'acik', openedAt: today })
const run = (invoices: CallListInput['invoices'], rest: Partial<CallListInput> = {}) =>
  buildCallList({ customers: [...new Set(invoices.map((i) => i.customerId))].map((id) => ({ id })), invoices, promises: [], disputes: [], messages: [], today, ...rest })
const ids = (l: ReturnType<typeof run>) => l.map((c) => c.customerId)

describe('bugünün listesi', () => {
  it('geçmiş kaydı olmayan müşteriyi de listeler (Aşama 0, bulgu 6)', () => {
    expect(ids(run([I('A', '2026-12-14', 100_000), I('B', '2026-12-10', 900)]))).toEqual(['A', 'B'])
  })
  it('vadesi gelmemiş, bugün dolan ve kapanmış fatura listeye girmez', () => {
    expect(run([I('A', '2027-01-10', 100), I('B', today, 100), I('C', '2026-12-01', 100, { payments: [{ id: 'p', date: today, amount: 100 }] })])).toEqual([])
  })
  it('söz günü dahil bekler, ertesi gün en üste çıkar', () => {
    const inv = [I('A', '2026-12-01', 100), I('B', '2026-10-01', 90_000)]
    expect(ids(run(inv, { promises: [promise({ promisedDate: '2026-12-26' })] }))).toEqual(['B'])
    expect(ids(run(inv, { promises: [promise({ promisedDate: today })] }))).toEqual(['B'])
    const late = run(inv, { promises: [promise({ promisedDate: '2026-12-23' })] })
    expect(ids(late)).toEqual(['A', 'B'])
    expect(late[0].reason).toBe('23 Aralık için ödeme sözü vermişti, ödeme görünmüyor.')
  })
  it('eski söz bozulsa da yeni söz verildiyse bekler', () => {
    expect(run([I('A', '2026-12-01', 100)], { promises: [promise({ id: '1', promisedDate: '2026-12-10', createdAt: '2026-12-05T10:00:00' }), promise({ id: '2', promisedDate: '2026-12-28' })] })).toEqual([])
  })
  it('itiraz faturayı, faturası belirsiz itiraz müşterinin tamamını durdurur', () => {
    const inv = [I('A', '2026-12-01', 100), I('A', '2026-12-05', 50)]
    expect(run(inv, { disputes: [dispute('A-2026-12-01')] })[0].overdue).toEqual({ TRY: 50 })
    expect(run(inv, { disputes: [dispute('')] })).toEqual([])
  })
  it('bugün mesaj gönderilen müşteri listeden çıkar', () => {
    expect(run([I('A', '2026-12-01', 100)], { messages: [msg('2026-12-24T09:00:00')] })).toEqual([])
  })
  it('dövizi TL toplamına ve tutar sıralamasına katmaz', () => {
    const l = run([I('A', '2026-12-14', 50_000, { currency: 'USD' }), I('A', '2026-12-15', 10), I('B', '2026-12-14', 1000)])
    expect(ids(l)).toEqual(['B', 'A'])
    expect(l[1].overdue).toEqual({ USD: 50_000, TRY: 10 })
  })
  it('büyük yeni alacak, küçük eski alacaktan önce gelir', () => {
    expect(ids(run([I('A', '2026-08-01', 1000), I('B', '2026-12-14', 100_000)]))).toEqual(['B', 'A'])
  })
})

describe('sebep cümlesi veriden gelir', () => {
  const reason = (inv: CallListInput['invoices'], rest: Partial<CallListInput> = {}) => run(inv, rest).find((c) => c.customerId === 'A')!.reason
  const others = [I('X', '2026-09-01', 70), I('Y', '2026-12-10', 830)]
  it.each<[string, CallListInput['invoices'], Partial<CallListInput>]>([
    ['Son 2 mesajınıza cevap vermedi.', [I('A', '2026-12-01', 100)], { messages: [msg('2026-12-10T10:00:00'), msg('2026-12-18T10:00:00')] }],
    ['Gecikmiş TL alacağınızın %53 kadarı bu müşteride.', [I('A', '2026-12-01', 1000)], {}],
    ['En uzun süredir bekleyen alacağınız.', [I('A', '2026-08-01', 100)], {}],
    ['Vadesi geçmiş 2 faturası var.', [I('A', '2026-12-01', 60), I('A', '2026-12-02', 40)], {}],
    ['Vadesi yeni geçti.', [I('A', '2026-12-20', 100)], {}],
    ['1 Aralık vadeli faturası ödenmedi.', [I('A', '2026-12-01', 100)], {}],
    ['Borcunun bir kısmını ödedi, kalanı bekliyor.', [I('A', '2026-12-01', 200, { payments: [{ id: 'p', date: '2026-12-20', amount: 100 }] })], {}],
  ])('%s', (text, inv, rest) => expect(reason([...inv, ...others], rest)).toBe(text))
  it('oran, söz verip bekleyen müşterinin borcunu da hesaba katar', () => {
    const inv = [I('A', '2026-12-01', 1000), ...others, I('Z', '2026-07-01', 1900)]
    const l = run(inv, { promises: [promise({ customerId: 'Z', invoiceIds: ['Z-2026-07-01'], amount: 1900 })] })
    expect(l.map((c) => c.reason)).toContain('Gecikmiş TL alacağınızın %26 kadarı bu müşteride.')
    expect(l.map((c) => c.reason)).not.toContain('En uzun süredir bekleyen alacağınız.')
  })
  it('araya cevap girdiyse "cevap vermedi" demez', () => {
    expect(reason([I('A', '2026-12-01', 100), ...others], { messages: [msg('2026-12-10T10:00:00'), msg('2026-12-12T10:00:00'), msg('2026-12-13T10:00:00', 'gelen')] })).not.toMatch(/cevap/)
  })
  it('örnek günde 12 müşteri var, en üstte sözü geçen', () => {
    const l = buildCallList({ ...sampleDay(new Date(2026, 11, 24)), today })
    expect(l.length).toBe(12)
    expect(l[0].reason).toMatch(/^23 Aralık için/)
  })
})
