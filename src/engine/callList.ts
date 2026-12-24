/** Bugün aranacak müşteriler: sıralama ve her biri için kayıttan gelen tek cümlelik sebep */
import type { CallLog, Dispute, Invoice, ISODate, Message, PaymentPromise } from '../types'
import type { Currency } from './importer'
import { daysOverdue, openAmount, round2 } from './invoices'
import { evaluatePromise } from './promises'
import { formatDayMonthTR } from './text'

export interface CallCandidate {
  customerId: string
  priority: number
  /** Kullanıcıya gösterilen tek cümle */
  reason: string
  /** Vadesi geçmiş kalan, para birimine göre ayrı */
  overdue: Partial<Record<Currency, number>>
  maxOverdueDays: number
  invoiceIds: string[]
}

export interface CallListInput {
  customers: { id: string }[]
  invoices: (Invoice & { currency?: Currency })[]
  promises: PaymentPromise[]
  /** invoiceId boşsa itiraz müşterinin tamamı içindir */
  disputes: Dispute[]
  messages: Message[]
  callLogs?: CallLog[]
  today: ISODate
}

const group = <T extends { customerId: string }>(list: T[]) => {
  const m = new Map<string, T[]>()
  for (const x of list) m.set(x.customerId, [...(m.get(x.customerId) ?? []), x])
  return (id: string) => m.get(id) ?? []
}

export function buildCallList(input: CallListInput): CallCandidate[] {
  const { today } = input
  const invoicesOf = group(input.invoices), promisesOf = group(input.promises), disputesOf = group(input.disputes)
  const messagesOf = group(input.messages), callsOf = group(input.callLogs ?? [])

  const found = input.customers.flatMap(({ id }) => {
    const disputes = disputesOf(id).filter((d) => d.status !== 'cozuldu')
    if (disputes.some((d) => !d.invoiceId)) return []
    const disputed = new Set(disputes.map((d) => d.invoiceId))
    const overdue = invoicesOf(id).filter((i) => i.dueDate < today && openAmount(i) > 0 && !disputed.has(i.id))
    if (!overdue.length) return []
    // Bugün zaten arandıysa ya da mesaj gönderildiyse yarına kalır
    if (callsOf(id).some((l) => l.at.slice(0, 10) === today)) return []
    const messages = messagesOf(id).filter((m) => m.channel !== 'phone').sort((a, b) => (a.at < b.at ? 1 : -1))
    if (messages.some((m) => m.direction === 'giden' && m.at.slice(0, 10) === today)) return []

    const promise = [...promisesOf(id)].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0]
    const status = promise && evaluatePromise(promise, input.invoices, today)
    if (status === 'bekliyor') return []

    const totals: Partial<Record<Currency, number>> = {}
    for (const i of overdue) totals[i.currency ?? 'TRY'] = round2((totals[i.currency ?? 'TRY'] ?? 0) + openAmount(i))
    const reply = messages.findIndex((m) => m.direction === 'gelen')
    return [{
      id, overdue, totals, tl: totals.TRY ?? 0,
      days: Math.max(...overdue.map((i) => daysOverdue(i, today))),
      broken: status === 'bozuldu' ? promise : undefined,
      unanswered: reply === -1 ? messages.length : reply,
    }]
  })

  // Döviz TL ile karşılaştırılamaz: tutar sıralaması yalnız TL üzerinden yapılır, dövizli alacak gecikmesiyle sıralanır
  // Cümledeki oran ve "en uzun" iddiası, söz ya da itiraz yüzünden bekletilenleri de sayar
  const late = input.invoices.filter((i) => i.dueDate < today && openAmount(i) > 0)
  const allTL = late.reduce((s, i) => ((i.currency ?? 'TRY') === 'TRY' ? s + openAmount(i) : s), 0)
  const oldest = Math.max(...late.map((i) => daysOverdue(i, today)), 0)
  const maxTL = Math.max(...found.map((c) => c.tl), 1)
  const maxDays = Math.max(...found.map((c) => c.days), 0)
  const only = <T,>(pick: (c: (typeof found)[number]) => T, v: T) => found.length > 2 && found.filter((c) => pick(c) === v).length === 1

  const reasonFor = (c: (typeof found)[number]): string => {
    if (c.broken) return `${formatDayMonthTR(c.broken.promisedDate)} için ödeme sözü vermişti, ödeme görünmüyor.`
    if (c.unanswered >= 2) return `Son ${c.unanswered} mesajınıza cevap vermedi.`
    if (c.tl === maxTL && only((x) => x.tl, maxTL)) return `Gecikmiş TL alacağınızın %${Math.round((c.tl / allTL) * 100)} kadarı bu müşteride.`
    if (c.days === oldest && only((x) => x.days, maxDays)) return 'En uzun süredir bekleyen alacağınız.'
    if (c.overdue.some((i) => i.payments.length)) return 'Borcunun bir kısmını ödedi, kalanı bekliyor.'
    if (c.overdue.length > 1) return `Vadesi geçmiş ${c.overdue.length} faturası var.`
    return c.days <= 7 ? 'Vadesi yeni geçti.' : `${formatDayMonthTR(c.overdue[0].dueDate)} vadeli faturası ödenmedi.`
  }

  return found
    .map((c) => ({
      customerId: c.id,
      priority: Math.round((c.broken ? 100 : 0) + Math.sqrt(c.tl / maxTL) * 45 + Math.min(1, c.days / 90) * 25 + (c.unanswered >= 2 ? 15 : 0)),
      reason: reasonFor(c), overdue: c.totals, maxOverdueDays: c.days, invoiceIds: c.overdue.map((i) => i.id), tl: c.tl,
    }))
    .sort((a, b) => b.priority - a.priority || b.tl - a.tl || b.maxOverdueDays - a.maxOverdueDays)
    .map(({ tl: _, ...c }) => c)
}

export interface Waiting {
  customerId: string
  why: 'soz' | 'itiraz' | 'mesaj'
  /** Söz günü */
  date?: ISODate
}

/** Vadesi geçmiş borcu olduğu hâlde bugün listelenmeyenler ve sebebi. Bekletilen müşteri unutulmasın diye gösterilir. */
export function buildWaiting(input: CallListInput): Waiting[] {
  const { today } = input
  const listed = new Set(buildCallList(input).map((c) => c.customerId))
  const promisesOf = group(input.promises), disputesOf = group(input.disputes)
  const late = new Set(input.invoices.filter((i) => i.dueDate < today && openAmount(i) > 0).map((i) => i.customerId))
  const order = { itiraz: 0, soz: 1, mesaj: 2 }
  return input.customers
    .filter(({ id }) => late.has(id) && !listed.has(id))
    .map(({ id }): Waiting => {
      const disputes = disputesOf(id).filter((d) => d.status !== 'cozuldu')
      const free = input.invoices.some((i) => i.customerId === id && i.dueDate < today && openAmount(i) > 0 && !disputes.some((d) => !d.invoiceId || d.invoiceId === i.id))
      if (!free) return { customerId: id, why: 'itiraz' }
      const last = [...promisesOf(id)].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0]
      if (last && evaluatePromise(last, input.invoices, today) === 'bekliyor') return { customerId: id, why: 'soz', date: last.promisedDate }
      return { customerId: id, why: 'mesaj' }
    })
    .sort((a, b) => order[a.why] - order[b.why] || (a.date ?? '').localeCompare(b.date ?? ''))
}
