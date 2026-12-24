/** Gelen cevabı okuma ve kullanıcının onayladığı sonucu kayda geçirme */
import { localStamp, toISODate } from '../engine/dates'
import type { Currency } from '../engine/importer'
import { openAmount, round2 } from '../engine/invoices'
import { paidSincePromise } from '../engine/promises'
import { classifyReply } from '../engine/replyParser'
import type { DisputeReason, ISODate, ReplyClassification } from '../types'
import { openTotals } from './mergeList'
import { messageInvoices } from './message'
import { makeId, type PilotData, type PilotInvoice } from './model'

/** Sözün ve ödemenin konusu: vadesi geçen, itirazsız faturalar; yoksa sıradaki fatura */
export const dueInvoices = messageInvoices

/** WhatsApp'tan birden çok mesaj kopyalanınca her satırın başına eklenen "[24.12.2026 10:15] Ad:" bölümü */
const STAMP = /^\s*\[?(?:(\d{1,2})[./](\d{1,2})[./](\d{2,4}),? +\d{1,2}[:.]\d{2}(?:[:.]\d{2})?|\d{1,2}:\d{2},? +(\d{1,2})[./](\d{1,2})[./](\d{2,4}))\]?\s*(?:-\s*)?[^:\n]{1,40}:[ \t]*/gm

export function cleanPaste(raw: string, today: ISODate): { body: string; date?: ISODate } {
  let date: ISODate | undefined
  const body = raw.replace(STAMP, (_, d1, m1, y1, d2, m2, y2) => {
    const [d, m, y] = [+(d1 ?? d2), +(m1 ?? m2), +(y1 ?? y2)]
    const full = new Date(y < 100 ? 2000 + y : y, m - 1, d)
    if (full.getMonth() === m - 1 && toISODate(full) <= today) date = toISODate(full)
    return ''
  })
  return { body: body.trim(), date }
}

export function readReply(data: PilotData, customerId: string, body: string, received: ISODate, today: ISODate): ReplyClassification & { invoiceId?: string } {
  const open = data.invoices.filter((i) => i.customerId === customerId && openAmount(i) > 0)
  // Mesajda geçen fatura numarası tutar ya da tarih sanılmasın
  let text = body
  let invoiceId: string | undefined
  for (const i of [...open].sort((a, b) => b.no.length - a.no.length)) {
    if (i.no.trim().length < 3) continue
    const no = new RegExp(`(?<![\\p{L}\\d])${i.no.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'giu')
    text = text.replace(no, (m) => {
      invoiceId ??= i.id
      return '#'.repeat(m.length)
    })
  }
  const result = classifyReply(text, { today: received, open: openTotals(dueInvoices(data, customerId, today)) })
  const { date } = result.extracted
  // Cevap eskiyse içindeki gün de geçmiş olabilir
  if (date && date < today) {
    delete result.extracted.date
    result.notes.push('Yazdığı gün geçmiş.')
  }
  return { ...result, invoiceId }
}

export type ReplyRecord =
  | { kind: 'soz'; date: ISODate; amount: number; currency: Currency }
  | { kind: 'itiraz'; invoiceId: string; reason: DisputeReason }
  | { kind: 'odendi'; amount: number; currency: Currency }
  | { kind: 'belirsiz' }

/** Ödemeyi eskiden yeniye faturalara dağıtır */
export function applyPayment(invoices: PilotInvoice[], ids: string[], amount: number, date: ISODate, newId = makeId): PilotInvoice[] {
  let left = amount
  const paid = new Map<string, PilotInvoice>()
  for (const i of invoices.filter((x) => ids.includes(x.id)).sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1))) {
    const part = Math.min(left, openAmount(i))
    if (part <= 0) continue
    paid.set(i.id, { ...i, payments: [...i.payments, { id: newId(), date, amount: round2(part) }] })
    left = round2(left - part)
  }
  return invoices.map((i) => paid.get(i.id) ?? i)
}

type Records = Pick<PilotData, 'invoices' | 'promises' | 'disputes' | 'messages'>

export function applyReply(data: PilotData, customerId: string, reply: { body: string; received: ISODate }, r: ReplyRecord, now: Date, newId = makeId): Records {
  const today = toISODate(now)
  let { invoices, promises, disputes, messages } = data
  const due = dueInvoices(data, customerId, today)
  if (reply.body.trim()) {
    // Eski günün cevabı, o gün gönderilen mesajdan sonra sayılır
    const at = reply.received === today ? localStamp(now) : `${reply.received}T23:59:59`
    messages = [...messages, { id: newId(), customerId, invoiceIds: due.map((i) => i.id), direction: 'gelen', channel: 'whatsapp', at, body: reply.body.trim() }]
  }
  if (r.kind === 'soz') {
    const promise = { id: newId(), customerId, invoiceIds: due.filter((i) => i.currency === r.currency).map((i) => i.id), promisedDate: r.date, amount: r.amount, createdAt: localStamp(now), source: 'whatsapp' as const, status: 'bekliyor' as const, createdBy: '' }
    promises = [...promises, { ...promise, paidBefore: paidSincePromise(promise, invoices, today) }]
  } else if (r.kind === 'itiraz') {
    const amount = invoices.find((i) => i.id === r.invoiceId)
    disputes = [...disputes, { id: newId(), customerId, invoiceId: r.invoiceId, reason: r.reason, amount: amount ? openAmount(amount) : 0, description: reply.body.trim(), ownerId: '', status: 'acik', openedAt: today }]
  } else if (r.kind === 'odendi') {
    invoices = applyPayment(invoices, due.filter((i) => i.currency === r.currency).map((i) => i.id), r.amount, today, newId)
  }
  return { invoices, promises, disputes, messages }
}
