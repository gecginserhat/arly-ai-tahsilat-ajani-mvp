import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildCallList, buildWaiting } from '../../engine/callList'
import { addDays, toISODate } from '../../engine/dates'
import { openAmount } from '../../engine/invoices'
import { evaluatePromise } from '../../engine/promises'
import { sampleDay } from '../../samples/day'
import { backupText, parseBackup } from '../backup'
import { draft } from '../message'
import type { PilotData } from '../model'
import { applyReply, cleanPaste, readReply, type ReplyRecord } from '../reply'

const now = new Date(2026, 11, 24, 15, 0)
const today = '2026-12-24'
const A = 'ornek-6' // Çınar Boya: 8.000 + 4.350 + 5.100 TL
let d: PilotData
beforeEach(() => { d = sampleDay(now) })
const save = (r: ReplyRecord, body = 'x', data = d) => ({ ...data, ...applyReply(data, A, { body, received: today }, r, now) })
const listed = (data: PilotData, day = today) => buildCallList({ ...data, today: day }).map((c) => c.customerId)
const waiting = (data: PilotData, day = today) => buildWaiting({ ...data, today: day }).find((w) => w.customerId === A)
const soz = (amount: number): ReplyRecord => ({ kind: 'soz', date: '2026-12-26', amount, currency: 'TRY' })

describe('cevap → kayıt', () => {
  it('söz günü dahil listeden çıkar, ertesi gün en üste döner', () => {
    const s = save(soz(17_450))
    expect(listed(s)).not.toContain(A)
    expect(waiting(s)).toEqual({ customerId: A, why: 'soz', date: '2026-12-26' })
    expect(listed(s, '2026-12-26')).not.toContain(A)
    // Örnekte sözü daha önce geçmiş bir müşteri daha var; ikisi de en üstte
    expect(listed(s, '2026-12-27').slice(0, 2)).toContain(A)
    expect(listed({ ...s, promises: s.promises.slice(-1) }, '2026-12-27')[0]).toBe(A)
  })
  it('söz verilen ödeme gelince söz tutulur, kalan borç yeniden listelenir', () => {
    const s = save(soz(8_000))
    const paid = save({ kind: 'odendi', amount: 8_000, currency: 'TRY' }, '', s)
    expect(evaluatePromise(paid.promises.at(-1)!, paid.invoices, today)).toBe('tutuldu')
    expect(paid.invoices.filter((i) => i.customerId === A).map((i) => openAmount(i))).toEqual([0, 4350, 5100])
    expect(listed(paid)).toContain(A)
  })
  it('aynı gün önce gelen ödeme, sonra verilen sözü tutulmuş saymaz', () => {
    const paid = save({ kind: 'odendi', amount: 9_000, currency: 'TRY' })
    const s = save(soz(8_450), 'kalanı cuma', paid)
    expect(evaluatePromise(s.promises.at(-1)!, s.invoices, today)).toBe('bekliyor')
    expect(listed(s, '2026-12-27')).toContain(A)
  })
  it('itiraz yalnız o faturayı durdurur; fatura belli değilse müşteriyi', () => {
    const one = save({ kind: 'itiraz', invoiceId: `${A}-0`, reason: 'kalite' })
    expect(draft(one, A, 'net', now)!.invoiceIds).toEqual([`${A}-1`, `${A}-2`])
    expect(listed(one)).toContain(A)
    const all = save({ kind: 'itiraz', invoiceId: '', reason: 'diger' })
    expect(draft(all, A, 'net', now)).toBeNull()
    expect(waiting(all)?.why).toBe('itiraz')
    expect(listed({ ...all, disputes: all.disputes.map((x) => ({ ...x, status: 'cozuldu' as const })) })).toContain(A)
  })
  it('belirsiz cevap yalnız mesaj olarak yazılır', () => {
    const s = save({ kind: 'belirsiz' }, 'bakarız')
    expect(s.messages.at(-1)).toMatchObject({ direction: 'gelen', body: 'bakarız' })
    expect([s.promises, s.disputes, s.invoices]).toEqual([d.promises, d.disputes, d.invoices])
  })
  it('yeni kayıtlar yedekten birebir döner', () => {
    const s = save({ kind: 'itiraz', invoiceId: '', reason: 'diger' }, 'x', save(soz(100)))
    expect(parseBackup(backupText(s, now)).data).toEqual({ ...s, backup: { at: '2026-12-24T15:00:00', later: '' } })
  })
})

describe('cevabı okuma', () => {
  it('fatura numarasını tanır, tutar sanmaz', () => {
    d.invoices.find((i) => i.id === `${A}-1`)!.no = '4350'
    expect(readReply(d, A, '4350 nolu faturadaki mallar kırık geldi', today, today)).toMatchObject({ label: 'itiraz', invoiceId: `${A}-1`, extracted: { disputeReason: 'kalite' } })
    expect(readReply(d, A, '4350 faturasını cuma öderim', today, today).extracted.amount).toBeUndefined()
  })
  it('"yarısı" toplam borca göre hesaplanır', () => {
    expect(readReply(d, A, 'yarısını cuma öderim', today, today).extracted).toMatchObject({ amount: 8725, date: '2026-12-25' })
  })
  it('gün, cevabın geldiği tarihe göre hesaplanır; geçmişse yazılmaz', () => {
    expect(readReply(d, A, 'yarın öderim', '2026-12-23', today).extracted.date).toBe(today)
    const old = readReply(d, A, 'yarın öderim', '2026-12-20', today)
    expect([old.extracted.date, old.notes]).toEqual([undefined, ['Yazdığı gün geçmiş.']])
  })
  it("WhatsApp'ın eklediği tarih ve ad, cevaptan ayrılır", () => {
    expect(cleanPaste('[23.12.2026 10:15] Ali Veli: Merhaba\n[23.12.2026 10:16] Ali Veli: Cuma öderim', today)).toEqual({ body: 'Merhaba\nCuma öderim', date: '2026-12-23' })
    expect(cleanPaste('[10:15, 23.12.2026] Ali: yarın', today)).toEqual({ body: 'yarın', date: '2026-12-23' })
    expect(cleanPaste('Cuma 28.12.2026: olur', today).body).toBe('Cuma 28.12.2026: olur')
  })
})

it('son kayıt geri alınabilir', async () => {
  const mem = new Map<string, string>()
  vi.resetModules()
  vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) })
  const { useStore, pickData } = await import('../store')
  useStore.getState().loadSample()
  const before = pickData(useStore.getState())
  const day = toISODate(new Date())
  useStore.getState().saveReply(A, { body: 'yarın', received: day }, { kind: 'soz', date: addDays(day, 1), amount: 5, currency: 'TRY' })
  expect(useStore.getState().promises.length).toBe(2)
  useStore.getState().promisePaid(useStore.getState().promises[1].id)
  expect(useStore.getState().invoices).not.toEqual(before.invoices)
  useStore.getState().undoLast()
  expect(useStore.getState().invoices).toEqual(before.invoices)
  expect(mem.get('arly-pilot')).not.toContain('undo')
})
