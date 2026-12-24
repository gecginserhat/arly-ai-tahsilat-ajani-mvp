import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildCallList } from '../../engine/callList'
import { hasBlocking } from '../../engine/compliance'
import { toISODate } from '../../engine/dates'
import { sampleDay } from '../../samples/day'
import { backupText, parseBackup } from '../backup'
import { draft, issuesFor, mailtoUrl, whatsappUrl } from '../message'
import type { PilotData } from '../model'

const now = new Date(2026, 11, 24, 10, 0)
let d: PilotData
beforeEach(() => { d = sampleDay(now) })

describe('mesaj ekranı kuralları', () => {
  it('sözü geçen müşteriye sözünü, ötekine vadesi geçen faturalarını yazar', () => {
    expect(draft(d, 'ornek-0', 'nazik', now)!.body).toContain('23.12.2026 için 18.500,00 TL')
    expect(draft(d, 'ornek-6', 'nazik', now)!.invoiceIds.length).toBe(3)
  })
  it('itirazlı fatura mesaja girmez, müşteri itirazında mesaj hazırlanmaz', () => {
    const dispute = { id: 'i', customerId: 'ornek-6', invoiceId: 'ornek-6-0', reason: 'kalite' as const, amount: 1, description: '', ownerId: '', status: 'acik' as const, openedAt: '2026-12-20' }
    expect(draft({ ...d, disputes: [dispute] }, 'ornek-6', 'net', now)!.invoiceIds).toEqual(['ornek-6-1', 'ornek-6-2'])
    expect(draft({ ...d, disputes: [{ ...dispute, invoiceId: '' }] }, 'ornek-6', 'net', now)).toBeNull()
  })
  it('tehdidi engeller ama müşterinin adındaki kelimeye takılmaz', () => {
    d.customers[5].name = 'Hediye Dünyası Avukatlık'
    const body = draft(d, 'ornek-5', 'nazik', now)!.body
    expect(hasBlocking(issuesFor(d, 'ornek-5', [], body, now))).toBe(false)
    expect(hasBlocking(issuesFor(d, 'ornek-5', [], `${body} İcraya veririz.`, now))).toBe(true)
  })
  it('bağlantılar Türkçe harf, satır sonu ve & işaretini bozmaz', () => {
    const text = 'Şu & şu: %20 mi?\nÇok teşekkürler #1'
    const wa = new URL(whatsappUrl('905320001001', text))
    expect([wa.origin + wa.pathname, wa.searchParams.get('text')]).toEqual(['https://wa.me/905320001001', text])
    expect(decodeURIComponent(mailtoUrl('a@b.example', 'Konu & ş', text).split('body=')[1])).toBe(text.replace('\n', '\r\n'))
  })
})

describe('gönderim kaydı ve yedek', () => {
  const mem = new Map<string, string>()
  const store = async () => {
    vi.resetModules()
    vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) })
    return (await import('../store')).useStore
  }
  beforeEach(() => mem.clear())

  it('kullanıcı "evet" demeden gönderildi sayılmaz; soru uygulama kapansa da kalır', async () => {
    let s = await store()
    s.getState().loadSample()
    const before = s.getState().messages.length
    s.getState().openMessage({ customerId: 'ornek-1', invoiceIds: [], channel: 'whatsapp', body: 'x' })
    expect(s.getState().messages.length).toBe(before)
    s = await store()
    expect(s.getState().pending?.customerId).toBe('ornek-1')
    s.getState().answerPending(false)
    expect([s.getState().messages.length, s.getState().pending]).toEqual([before, null])
    const list = () => buildCallList({ ...s.getState(), today: toISODate(new Date()) }).map((c) => c.customerId)
    expect(list()).toContain('ornek-1')
    s.getState().openMessage({ customerId: 'ornek-1', invoiceIds: [], channel: 'whatsapp', body: 'x' })
    s.getState().answerPending(true)
    expect(s.getState().messages.at(-1)).toMatchObject({ customerId: 'ornek-1', direction: 'giden', body: 'x' })
    expect(list()).not.toContain('ornek-1')
  })
  it('yedek al, her şeyi sil, geri yükle: veri birebir döner', async () => {
    const s = await store()
    const { pickData } = await import('../store')
    s.getState().loadSample()
    s.getState().setSettings({ businessName: 'Örnek Ticaret', tone: 'net' })
    s.getState().addNote('ornek-2', 'Muhasebeci salı günü orada')
    const saved = pickData(s.getState())
    const text = backupText(saved, now)
    s.getState().clear()
    expect(s.getState()).toMatchObject({ customers: [], settings: { businessName: '' } })
    s.getState().restore(parseBackup(text).data)
    expect(pickData(s.getState())).toEqual({ ...saved, backup: { at: '2026-12-24T10:00:00', later: '' } })
  })
  it('bozuk ya da yabancı dosyayı geri yüklemez', () => {
    const good = JSON.parse(backupText(d, now))
    const bad = (change: (x: typeof good) => void) => { const c = structuredClone(good); change(c); return () => parseBackup(JSON.stringify(c)) }
    expect(() => parseBackup('{yarım')).toThrow('yarım kalmış')
    expect(() => parseBackup('{"a":1}')).toThrow('Arly yedeği değil')
    expect(bad((c) => { c.data.invoices[0].amount = '100' })).toThrow('faturalar')
    expect(bad((c) => { c.data.invoices[0].customerId = 'yok' })).toThrow('faturalar')
    expect(bad((c) => { delete c.data.promises })).toThrow('sözler')
    expect(bad((c) => { c.data.settings.tone = 'sert' })).toThrow('ayarlar')
    expect(bad((c) => { c.version = 9 })).toThrow('sürüm')
  })
  it('eski sürümden kalan kayıt ayar alanları olmadan da açılır', async () => {
    const { settings: _s, pending: _p, ...old } = d
    mem.set('arly-pilot', JSON.stringify({ state: old, version: 1 }))
    const s = await store()
    expect(s.getState().settings.tone).toBe('nazik')
    expect(s.getState().customers.length).toBe(13)
  })
})
