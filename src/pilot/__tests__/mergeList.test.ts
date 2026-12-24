import { beforeEach, describe, expect, it, vi } from 'vitest'
import { acceptedRows, validateRows, type Row } from '../../engine/importer'
import { openAmount } from '../../engine/invoices'
import { evaluatePromise } from '../../engine/promises'
import { answerMissing, applyList, conflicts, matchCustomers, nameKey, openTotals, type Answer } from '../mergeList'
import { emptyData, type PilotData } from '../model'

let n = 0
const newId = () => `id${++n}`
/** satır: ad, no, vade, kalan, [cari kod], [telefon] */
const read = (rows: Row[]) => validateRows(rows, { unvan: 0, faturaNo: 1, vade: 2, kalan: 3, cariKod: 4, telefon: 5 }, { headerRow: -1, today: '2026-12-24' })
const load = (data: PilotData, list: Row[], answers: Record<string, Answer> = {}, day = '2026-12-24') => {
  const rows = read(list)
  return applyList(data, { rows, accepted: acceptedRows(rows), answers, fileName: 'liste.csv', now: new Date(`${day}T10:00:00`), newId })
}
const open = (d: PilotData) => d.invoices.map((i) => [i.no || i.dueDate, openAmount(i)])

describe('müşteri eşleme', () => {
  it('yazım farkını giderir, farklı şirket türünü aynı saymaz', () => {
    expect(nameKey('YILDIZ GIDA SAN. VE TİC. LTD. ŞTİ.')).toBe(nameKey('Yildiz Gıda Sanayi ve Ticaret Limited Şirketi'))
    expect(nameKey('Demir Yapı A.Ş.')).toBe(nameKey('DEMİR YAPI AŞ'))
    expect(nameKey('Demir Yapı A.Ş.')).not.toBe(nameKey('Demir Yapı Ltd. Şti.'))
  })
  it('sorulan müşteriyi cevaba göre birleştirir ve bir daha sormaz', () => {
    const list: Row[] = [['Yıldız Gıda Ltd.', 'A1', '01.12.2026', 100], ['Yıldız Gıda', 'A2', '01.12.2026', 50]]
    const q = matchCustomers(emptyData(), acceptedRows(read(list))).questions
    expect(q.length).toBe(1)
    const same = load(emptyData(), list, { [q[0].id]: 'ayni' }).data
    expect(same.customers.length).toBe(1)
    const diff = load(emptyData(), list, { [q[0].id]: 'farkli' }).data
    expect(diff.customers.length).toBe(2)
    for (const d of [same, diff]) expect(matchCustomers(d, acceptedRows(read(list))).questions).toEqual([])
  })
  it('aynı ad farklı cari kodla gelirse sorar', () => {
    const q = matchCustomers(emptyData(), acceptedRows(read([['Kaya', 'A1', '01.12.2026', 1, '120.1'], ['Kaya', 'A2', '01.12.2026', 1, '120.2']]))).questions
    expect(q[0].reason).toMatch(/cari kodları farklı/)
  })
  it('çelişen cevapları yakalar', () => {
    const m = matchCustomers(emptyData(), acceptedRows(read([['Yıldız Gıda Ltd', '', '01.12.2026', 1], ['Yıldız Gıda', '', '01.12.2026', 1], ['Yıldız Gıda A.Ş.', '', '01.12.2026', 1]])))
    expect(m.questions.length).toBe(3)
    const [a, b, c] = m.questions.map((q) => q.id)
    expect(conflicts(m, { [a]: 'ayni', [b]: 'farkli', [c]: 'ayni' })).toEqual([b])
    expect(conflicts(m, { [a]: 'ayni', [b]: 'ayni', [c]: 'ayni' })).toEqual([])
  })
})

describe('yeni liste yükleme', () => {
  const first: Row[] = [['Deniz', 'D1', '01.11.2026', 1000], ['Deniz', 'D2', '01.12.2026', 500], ['Poyraz', 'P1', '15.11.2026', 300]]
  let base: PilotData
  beforeEach(() => {
    base = load(emptyData(), first, {}, '2026-12-17').data
    base.customers[0].notes = [{ id: 'n1', at: '2026-12-18T10:00:00', text: 'Muhasebeci perşembe geliyor' }]
    base.promises = [{ id: 's1', customerId: base.customers[0].id, invoiceIds: [base.invoices[0].id], promisedDate: '2026-12-23', amount: 1000, createdAt: '2026-12-18T10:00:00', source: 'whatsapp', status: 'bekliyor', createdBy: '' }]
  })

  it('aynı liste iki kez yüklenince hiçbir şey çoğalmaz', () => {
    const r = load(base, first)
    expect(r.report).toMatchObject({ created: 0, unchanged: 3, changed: 0, newCustomers: 0, missing: [] })
    expect(open(r.data)).toEqual(open(base))
  })
  it('listede olmayan faturayı silmez, sorar; not ve söz kalır', () => {
    const r = load(base, [first[1], first[2]])
    expect(r.data.invoices.length).toBe(3)
    expect(r.report.missing).toEqual([base.invoices[0].id])
    expect(r.data.invoices[0]).toMatchObject({ missingSince: '2026-12-24' })
    expect(openAmount(r.data.invoices[0])).toBe(1000)
    expect(r.data.customers[0].notes).toEqual(base.customers[0].notes)
    expect(r.data.promises).toEqual(base.promises)

    const paid = answerMissing(r.data, r.report.missing, true, new Date('2026-12-24T11:00:00'), newId)
    expect(openAmount(paid.invoices[0])).toBe(0)
    expect(evaluatePromise(paid.promises[0], paid.invoices, '2026-12-24')).toBe('tutuldu')
    const kept = answerMissing(r.data, r.report.missing, false, new Date())
    expect(openAmount(kept.invoices[0])).toBe(1000)
    expect(kept.invoices[0].missingSince).toBeUndefined()
  })
  it('azalan kalan ödeme olarak yazılır, yeniden artan geri alınır', () => {
    const r1 = load(base, [['Deniz', 'D1', '01.11.2026', 400], first[1], first[2]])
    expect(r1.report).toMatchObject({ changed: 1, unchanged: 2 })
    expect(r1.data.invoices[0].payments).toMatchObject([{ date: '2026-12-24', amount: 600 }])
    const r2 = load(r1.data, [['Deniz', 'D1', '01.11.2026', 1200], first[1], first[2]])
    expect(r2.data.invoices[0]).toMatchObject({ amount: 1200, payments: [] })
  })
  it('kalanı 0 gelen fatura kapanır, "ödendi mi" diye sorulmaz', () => {
    const r = load(base, [['Deniz', 'D1', '01.11.2026', 0], first[1], first[2]])
    expect(r.report).toMatchObject({ closed: 1, missing: [] })
    expect(openAmount(r.data.invoices[0])).toBe(0)
  })
  it('satırı okunamayan fatura için "ödendi mi" diye sormaz', () => {
    const r = load(base, [['Deniz', 'D1', '01.11.2026', 'abc'], first[1], first[2]])
    expect(r.report).toMatchObject({ missing: [], untouched: [base.invoices[0].id] })
    expect(openAmount(r.data.invoices[0])).toBe(1000)
  })
  it('ödendi denen fatura listede yine gelirse yeniden açılır', () => {
    const paid = answerMissing(base, [base.invoices[0].id], true, new Date('2026-12-20T10:00:00'), newId)
    const r = load(paid, first)
    expect(r.data.invoices.length).toBe(3)
    expect(openAmount(r.data.invoices[0])).toBe(1000)
  })
  it('vadesi değişen numaralı fatura yeni kayıt açmaz', () => {
    const r = load(base, [['Deniz', 'D1', '30.12.2026', 1000], first[1], first[2]])
    expect(r.report).toMatchObject({ created: 0, missing: [] })
    expect(r.data.invoices[0].dueDate).toBe('2026-12-30')
  })
  it('fatura no olmayan listede de çoğalmaz; aynı taksitler ayrı kalır', () => {
    const list: Row[] = [['Lodos', '', '01.11.2026', 100], ['Lodos', '', '01.12.2026', 100], ['Lodos', '', '01.12.2026', 250]]
    const a = load(emptyData(), list).data
    const b = load(a, [list[0], ['Lodos', '', '01.12.2026', 60], list[2]])
    expect(b.report).toMatchObject({ created: 0, unchanged: 2, changed: 1, missing: [] })
    expect(b.data.invoices.map((i) => openAmount(i))).toEqual([100, 60, 250])
  })
  it('iki kayıtlı müşteri birleşince not, söz ve faturalar tek müşteride toplanır', () => {
    const list: Row[] = [['Poyraz Deniz', 'X1', '01.12.2026', 10, '', '0532 000 00 01']]
    base.customers[0].phone = '05320000001'
    base.customers[1].phone = '+90 532 000 00 01'
    const q = matchCustomers(base, acceptedRows(read(list))).questions
    expect(q.length).toBe(2)
    const r = load(base, list, Object.fromEntries(q.map((x) => [x.id, 'ayni'])))
    expect(r.data.customers.length).toBe(1)
    const id = r.data.customers[0].id
    expect(r.data.invoices.every((i) => i.customerId === id)).toBe(true)
    expect(r.data.promises[0].customerId).toBe(id)
    expect(r.data.customers[0].notes.length).toBe(1)
  })
  it('para birimleri ayrı kalır; ekrandaki toplam listedekiyle aynıdır', () => {
    const r = load(emptyData(), [['Atlas', 'F1', '01.12.2026', '100 USD'], ['Atlas', 'F1', '01.12.2026', '100']])
    expect(openTotals(r.data.invoices)).toEqual({ USD: 100, TRY: 100 })
    expect(load(r.data, [['Atlas', 'F1', '01.12.2026', '100 USD'], ['Atlas', 'F1', '01.12.2026', '100']]).report).toMatchObject({ created: 0, unchanged: 2 })
  })
  it('kayıtlı telefonu listedeki farklı telefonla sessizce değiştirmez', () => {
    base.customers[0].phone = '0532 000 00 01'
    const r = load(base, [['Deniz', 'D1', '01.11.2026', 1000, '', '0533 000 00 09'], first[1], first[2]])
    expect(r.data.customers[0].phone).toBe('0532 000 00 01')
    expect(r.report.notes[0]).toMatch(/farklı bir telefon/)
  })
})

describe('saklama', () => {
  it('boş başlar, yalnız kendi anahtarına yazar, demo verisine dokunmaz', async () => {
    const mem = new Map<string, string>([['arly-demo', '{"eski":1}']])
    vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) })
    vi.resetModules()
    const { useStore } = await import('../store')
    expect(useStore.getState()).toMatchObject({ customers: [], invoices: [] })
    const rows = read([['Deniz', 'D1', '01.11.2026', 1000]])
    useStore.getState().apply({ rows, accepted: acceptedRows(rows), answers: {}, fileName: 'x.csv' })
    expect(JSON.parse(mem.get('arly-pilot')!).state.invoices.length).toBe(1)
    expect(mem.get('arly-demo')).toBe('{"eski":1}')
    expect([...mem.keys()]).toEqual(['arly-demo', 'arly-pilot'])
    expect(Math.abs(Date.parse(useStore.getState().uploads[0].at) - Date.now())).toBeLessThan(5000)
    vi.unstubAllGlobals()
  })
  it('gerçek liste yüklenince örnek veri karışmadan gider', async () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
    vi.resetModules()
    const { useStore } = await import('../store')
    useStore.getState().loadSample()
    expect(useStore.getState().sample).toBe(true)
    const rows = read([['Deniz Mobilya', 'D1', '01.11.2026', 1000]])
    useStore.getState().apply({ rows, accepted: acceptedRows(rows), answers: {}, fileName: 'x.csv' })
    expect(useStore.getState()).toMatchObject({ sample: false, promises: [], messages: [] })
    expect(useStore.getState().invoices.length).toBe(1)
    vi.unstubAllGlobals()
  })
  it('bozuk kaydı silmez, kenara koyar ve bildirir', async () => {
    const mem = new Map<string, string>([['arly-pilot', '{yarım']])
    vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: () => {} })
    vi.resetModules()
    const { useStore } = await import('../store')
    expect(mem.get('arly-pilot-okunamayan')).toBe('{yarım')
    await Promise.resolve()
    expect(useStore.getState().loadError).toBe(true)
    vi.unstubAllGlobals()
  })
})
