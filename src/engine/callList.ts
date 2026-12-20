/** Arama listesi: bugün aranması gereken müşteriler, öncelik puanı ve gerekçeleri */
import type { CallLog, Cheque, Customer, Dispute, InboundReply, ISODate, Invoice, Message, PaymentPromise, Segment } from '../types'
import { addDays, diffDays } from './dates'
import { daysOverdue, openAmount, round2 } from './invoices'
import { formatDateTR } from './text'

export interface CallReason {
  text: string
  points: number
  tone: 'kritik' | 'uyari' | 'bilgi'
}

export interface CallCandidate {
  customerId: string
  priority: number
  reasons: CallReason[]
  overdueAmount: number
  maxOverdueDays: number
  invoiceIds: string[]
  lastContactAt?: string
  /** İşlenmemiş müşteri cevabı varsa: aramadan önce okunmalı */
  unreadReplyId?: string
}

export interface CallListInput {
  customers: Customer[]
  invoices: Invoice[]
  promises: PaymentPromise[]
  cheques: Cheque[]
  disputes: Dispute[]
  messages: Message[]
  callLogs: CallLog[]
  replies?: InboundReply[]
  segments: Map<string, Segment>
  today: ISODate
}

export function buildCallList(input: CallListInput): CallCandidate[] {
  const { today } = input
  const out: CallCandidate[] = []
  const maxOverdueAmount = Math.max(
    1,
    ...input.customers.map((c) =>
      input.invoices.filter((i) => i.customerId === c.id && i.dueDate < today).reduce((s, i) => s + openAmount(i), 0),
    ),
  )

  for (const c of input.customers) {
    const disputed = new Set(input.disputes.filter((d) => d.customerId === c.id && d.status !== 'cozuldu').map((d) => d.invoiceId))
    const overdue = input.invoices.filter((i) => i.customerId === c.id && i.dueDate < today && openAmount(i) > 0 && !disputed.has(i.id))
    if (!overdue.length) continue
    if (input.callLogs.some((l) => l.customerId === c.id && l.at.slice(0, 10) === today)) continue
    const futurePromise = input.promises.find((p) => p.customerId === c.id && p.status === 'bekliyor' && p.promisedDate >= today)
    if (futurePromise) continue

    const reasons: CallReason[] = []
    const amount = round2(overdue.reduce((s, i) => s + openAmount(i), 0))
    const maxDays = Math.max(...overdue.map((i) => daysOverdue(i, today)))

    const amountPts = Math.round((Math.log10(1 + amount) / Math.log10(1 + maxOverdueAmount)) * 30)
    reasons.push({ text: `Vadesi geçen bakiye yüksek`, points: amountPts, tone: amountPts >= 25 ? 'kritik' : 'bilgi' })
    const dayPts = Math.round(Math.min(1, maxDays / 90) * 25)
    reasons.push({ text: `En eski fatura ${maxDays} gün gecikmede`, points: dayPts, tone: maxDays > 60 ? 'kritik' : maxDays > 30 ? 'uyari' : 'bilgi' })

    const broken = input.promises
      .filter((p) => p.customerId === c.id && p.status === 'bozuldu' && p.promisedDate >= addDays(today, -45))
      .sort((a, b) => (a.promisedDate < b.promisedDate ? 1 : -1))[0]
    if (broken) reasons.push({ text: `${formatDateTR(broken.promisedDate)} tarihli ödeme sözünü tutmadı`, points: 20, tone: 'kritik' })

    const thread = input.messages.filter((m) => m.customerId === c.id && m.channel !== 'phone').sort((a, b) => (a.at < b.at ? 1 : -1))
    let unanswered = 0
    for (const m of thread) {
      if (m.direction === 'gelen') break
      unanswered++
    }
    if (unanswered >= 2) reasons.push({ text: `Son ${unanswered} mesaja cevap vermedi`, points: 15, tone: 'uyari' })

    const seg = input.segments.get(c.id) ?? 'B'
    if (seg === 'D') reasons.push({ text: 'D segmenti: yüksek risk', points: 10, tone: 'kritik' })
    else if (seg === 'C') reasons.push({ text: 'C segmenti: riskli', points: 5, tone: 'uyari' })

    const bounced = input.cheques.find((ch) => ch.customerId === c.id && (ch.status === 'karsiliksiz' || ch.status === 'protestolu'))
    if (bounced) reasons.push({ text: 'Karşılıksız çek/senet geçmişi', points: 10, tone: 'kritik' })

    const upcomingCheque = input.cheques.find(
      (ch) => ch.customerId === c.id && ch.status === 'portfoyde' && diffDays(today, ch.dueDate) >= 0 && diffDays(today, ch.dueDate) <= 3,
    )
    if (upcomingCheque) reasons.push({ text: `${formatDateTR(upcomingCheque.dueDate)} vadeli çek için teyit`, points: 8, tone: 'bilgi' })

    if (c.preferredChannel === 'phone') reasons.push({ text: 'Telefonla iletişimi tercih ediyor', points: 5, tone: 'bilgi' })

    const lastContact = [...thread, ...input.callLogs.filter((l) => l.customerId === c.id).map((l) => ({ at: l.at }))]
      .map((m) => m.at)
      .sort()
      .pop()

    const priority = Math.min(100, reasons.reduce((s, r) => s + r.points, 0))
    if (priority < 35) continue
    out.push({
      customerId: c.id,
      priority,
      reasons: reasons.filter((r) => r.points > 0).sort((a, b) => b.points - a.points),
      overdueAmount: amount,
      maxOverdueDays: maxDays,
      invoiceIds: overdue.map((i) => i.id),
      lastContactAt: lastContact,
      unreadReplyId: input.replies?.filter((r) => r.customerId === c.id && !r.handled).sort((a, b) => (a.receivedAt < b.receivedAt ? 1 : -1))[0]?.id,
    })
  }
  return out.sort((a, b) => b.priority - a.priority)
}
