/** Uydurma örnek gün. Firmalar hayalidir; tarihler açıldığı güne göre hesaplanır. */
import { addDays, toISODate } from '../engine/dates'
import type { Currency } from '../engine/importer'
import { emptyData, type PilotData } from '../pilot/model'

/** ad, açık faturalar: [tutar, kaç gün gecikmiş, para birimi, ödenen] */
const ROWS: [string, [number, number, Currency?, number?][]][] = [
  ['Deniz Mobilya', [[18500, 34], [9300, 4]]],
  ['Poyraz Tekstil', [[86400, 41]]],
  ['Kuzey Yapı Market', [[25000, 84], [15000.75, 54]]],
  ['Lodos Ambalaj', [[31750, 19]]],
  ['Güney Elektrik', [[28400, 14, 'TRY', 10000]]],
  ['Pusula Denizcilik', [[2500, 33, 'USD'], [6200, 12]]],
  ['Çınar Boya', [[8000, 39], [4350, 9], [5100, 2]]],
  ['Meltem Kırtasiye', [[3150, 5]]],
  ['Zirve Makina', [[33000, 26]]],
  ['Yayla Süt Ürünleri', [[12100.25, 22]]],
  ['Ova Tarım', [[9900, 11]]],
  ['Pınar Cam', [[2200, 3]]],
  ['Rota Lojistik', [[12500, -18]]],
]

export function sampleDay(now: Date): PilotData {
  const today = toISODate(now)
  const at = (daysAgo: number) => `${addDays(today, -daysAgo)}T10:00:00`
  const data = emptyData()
  data.sample = true
  ROWS.forEach(([name, invoices], c) => {
    data.customers.push({ id: `ornek-${c}`, name, aliases: [], codes: [], phone: `0532 000 10 ${String(c + 1).padStart(2, '0')}`, email: '', notes: [] })
    invoices.forEach(([amount, late, currency = 'TRY', paid], i) => data.invoices.push({
      id: `ornek-${c}-${i}`, no: `ORN-${c + 1}${i + 1}`, customerId: `ornek-${c}`, issueDate: addDays(today, -late - 30), dueDate: addDays(today, -late),
      amount, currency, description: '', payments: paid ? [{ id: `ornek-p${c}`, date: addDays(today, -6), amount: paid }] : [],
    }))
  })
  data.promises.push({ id: 'ornek-soz', customerId: 'ornek-0', invoiceIds: ['ornek-0-0'], promisedDate: addDays(today, -1), amount: 18500, createdAt: at(8), source: 'whatsapp', status: 'bekliyor', createdBy: '' })
  for (const d of [12, 5]) data.messages.push({ id: `ornek-m${d}`, customerId: 'ornek-3', invoiceIds: ['ornek-3-0'], direction: 'giden', channel: 'whatsapp', at: at(d), body: '' })
  data.uploads.push({ id: 'ornek-liste', at: at(0), fileName: 'Örnek liste', invoiceCount: data.invoices.length })
  return data
}
