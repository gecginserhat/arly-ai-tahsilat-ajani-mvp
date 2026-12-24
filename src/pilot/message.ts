/** Seçilen müşteri için gönderilecek metin, uyarılar ve bağlantılar */
import { checkCompliance, type ComplianceIssue } from '../engine/compliance'
import { toISODate } from '../engine/dates'
import { openAmount } from '../engine/invoices'
import { evaluatePromise } from '../engine/promises'
import { generateMessage, type GeneratedMessage } from '../engine/templates'
import type { Settings, Tone } from '../types'
import type { PilotData, PilotInvoice } from './model'

const RULES: Settings = { sendWindowStart: '09:00', sendWindowEnd: '18:00', weekdaysOnly: true, maxMessagesPerWeek: 2, minHoursBetween: 24, senderSignature: '' }

/** Mesaja giren faturalar: vadesi geçenler; yoksa vadesi en yakın olan. İtirazlı fatura girmez. */
export function messageInvoices(data: PilotData, customerId: string, today: string): PilotInvoice[] {
  const disputes = data.disputes.filter((d) => d.customerId === customerId && d.status !== 'cozuldu')
  if (disputes.some((d) => !d.invoiceId)) return []
  const open = data.invoices.filter((i) => i.customerId === customerId && openAmount(i) > 0 && !disputes.some((d) => d.invoiceId === i.id)).sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1))
  const late = open.filter((i) => i.dueDate < today)
  return late.length ? late : open.slice(0, 1)
}

export function draft(data: PilotData, customerId: string, tone: Tone, now: Date): (GeneratedMessage & { invoiceIds: string[] }) | null {
  const today = toISODate(now)
  const invoices = messageInvoices(data, customerId, today)
  if (!invoices.length) return null
  const customer = data.customers.find((c) => c.id === customerId)!
  const last = data.promises.filter((p) => p.customerId === customerId).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0]
  const broken = last && evaluatePromise(last, data.invoices, today) === 'bozuldu' ? last : undefined
  const currency = data.invoices.find((i) => broken?.invoiceIds.includes(i.id))?.currency
  const { businessName, signature } = data.settings
  const message = generateMessage({
    customer, invoices, today, sender: [signature.trim(), businessName.trim()].filter(Boolean).join('\n'),
    promise: broken && { date: broken.promisedDate, amount: broken.amount, currency },
  }, tone)
  return { ...message, invoiceIds: invoices.map((i) => i.id) }
}

export const issuesFor = (data: PilotData, customerId: string, invoiceIds: string[], body: string, now: Date): ComplianceIssue[] => {
  // "Hediye Dünyası" ya da "… Avukatlık" adındaki müşteri, metin kuralına takılmasın
  const names = [data.customers.find((c) => c.id === customerId)?.name, data.settings.businessName, data.settings.signature]
  const text = names.reduce<string>((s, n) => (n?.trim() ? s.replaceAll(n.trim(), ' ') : s), body)
  return checkCompliance({ body: text, customerId, invoiceIds, now, settings: RULES, messages: data.messages, disputes: data.disputes, promises: data.promises })
}

export const whatsappUrl = (digits: string, body: string) => `https://wa.me/${digits}?text=${encodeURIComponent(body)}`
/** E-posta satır sonu CRLF ister */
export const mailtoUrl = (email: string, subject: string, body: string) =>
  `mailto:${encodeURIComponent(email.trim()).replace('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\r?\n/g, '\r\n'))}`
