import { describe, expect, it } from 'vitest'
import { checkCompliance, hasBlocking, nextSendSlot, riskyLanguage } from '../compliance'
import type { Message, Settings } from '../../types'

const DEFAULT_SETTINGS: Settings = {
  sendWindowStart: '09:00', sendWindowEnd: '18:00', weekdaysOnly: true, maxMessagesPerWeek: 2, minHoursBetween: 48,
  senderSignature: 'Deneme Ambalaj',
}

const base = {
  body: 'Merhaba, faturanızın vadesi geçti.', customerId: 'c1', invoiceIds: ['i1'],
  settings: DEFAULT_SETTINGS, messages: [] as Message[], disputes: [], promises: [],
}
const friday10 = new Date(2026, 11, 18, 10, 0)

describe('uyum kontrolü', () => {
  it('mesai içinde temiz metin uyarı üretmez', () => {
    expect(checkCompliance({ ...base, now: friday10 })).toEqual([])
  })

  it('akşam saatinde bir sonraki iş gününe planlar (cuma akşamı → pazartesi)', () => {
    const now = new Date(2026, 11, 18, 21, 30)
    const slot = nextSendSlot(now, DEFAULT_SETTINGS)!
    expect([slot.getDate(), slot.getHours()]).toEqual([21, 9])
    expect(checkCompliance({ ...base, now }).map((i) => i.code)).toContain('mesai_disi')
  })

  it('tehditkâr ifadeyi engeller', () => {
    const issues = checkCompliance({ ...base, now: friday10, body: 'Ödemezseniz icra takibi başlatılacak ve avukatımıza ileteceğiz.' })
    expect(hasBlocking(issues)).toBe(true)
  })

  it.each(['İcra', 'İCRAYA vereceğiz', 'ICRA takibi', 'Avukatımız arayacak', 'SON UYARI'])('büyük harfle yazılmış tehdidi yakalar: %s', (t) => {
    expect(riskyLanguage(t).threats.length).toBe(1)
  })
  it('tanıtım ifadesini engeller, masum kelimeye takılmaz', () => {
    expect(hasBlocking(checkCompliance({ ...base, now: friday10, body: 'Yıl sonu KAMPANYASI ve %20 indirim!' }))).toBe(true)
    expect(riskyLanguage('Son ödeme gününüz geçti. İcraat raporu ektedir.')).toEqual({ threats: [], promos: [], legal: false })
  })

  it('haftada ikiden fazla mesajda uyarır, engellemez', () => {
    const msg = (at: string): Message => ({ id: at, customerId: 'c1', invoiceIds: [], direction: 'giden', channel: 'whatsapp', at, body: '' })
    const issues = checkCompliance({ ...base, now: friday10, messages: [msg('2026-12-14T10:00:00'), msg('2026-12-16T10:00:00')] })
    const freq = issues.find((i) => i.code === 'siklik')!
    expect(freq.level).toBe('uyari')
  })

  it('açık itiraz ve bekleyen söz için uyarır', () => {
    const issues = checkCompliance({
      ...base, now: friday10,
      disputes: [{ id: 'd', customerId: 'c1', invoiceId: 'i1', reason: 'kalite', amount: 1, description: '', ownerId: 'u1', status: 'acik', openedAt: '2026-12-01' }],
      promises: [{ id: 'p', customerId: 'c1', invoiceIds: ['i1'], promisedDate: '2026-12-22', amount: 1, createdAt: '2026-12-15T10:00:00', source: 'phone', status: 'bekliyor', createdBy: 'u1' }],
    })
    expect(issues.map((i) => i.code)).toEqual(expect.arrayContaining(['acik_itiraz', 'bekleyen_soz']))
  })
})
