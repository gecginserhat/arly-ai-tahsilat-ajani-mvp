/** Hatırlatma akışları: segment + vade durumuna göre sıradaki adım ve tarihi */
import type { DunningFlow, DunningStep, InboundReply, ISODate, Invoice, PaymentPromise, Segment, Task } from '../types'
import { addDays, diffDays } from './dates'

export const DEFAULT_FLOWS: DunningFlow[] = [
  {
    segment: 'A',
    name: 'Güvenilir müşteriler',
    steps: [
      { id: 'A1', offsetDays: -3, action: 'mesaj', channel: 'email', tone: 'nazik', templateId: 'tpl-on-hatirlatma', label: 'Vadeden 3 gün önce nazik hatırlatma' },
      { id: 'A2', offsetDays: 0, action: 'mesaj', channel: 'whatsapp', tone: 'nazik', templateId: 'tpl-vade-gunu', label: 'Vade günü hatırlatma' },
      { id: 'A3', offsetDays: 7, action: 'mesaj', channel: 'whatsapp', tone: 'net', templateId: 'tpl-gecikme-net', label: 'Vade +7 gün: gecikme bildirimi' },
      { id: 'A4', offsetDays: 15, action: 'arama', tone: 'net', templateId: 'tpl-gecikme-net', label: 'Vade +15 gün: telefonla arama' },
      { id: 'A5', offsetDays: 30, action: 'resmi_yazi', channel: 'email', tone: 'resmi', templateId: 'tpl-resmi-yazi', label: 'Vade +30 gün: resmi ödeme talebi' },
    ],
  },
  {
    segment: 'B',
    name: 'İzlenmesi gereken müşteriler',
    steps: [
      { id: 'B1', offsetDays: -3, action: 'mesaj', channel: 'whatsapp', tone: 'nazik', templateId: 'tpl-on-hatirlatma', label: 'Vadeden 3 gün önce nazik hatırlatma' },
      { id: 'B2', offsetDays: 0, action: 'mesaj', channel: 'whatsapp', tone: 'nazik', templateId: 'tpl-vade-gunu', label: 'Vade günü hatırlatma' },
      { id: 'B3', offsetDays: 5, action: 'mesaj', channel: 'whatsapp', tone: 'net', templateId: 'tpl-gecikme-net', label: 'Vade +5 gün: gecikme bildirimi' },
      { id: 'B4', offsetDays: 12, action: 'arama', tone: 'net', templateId: 'tpl-gecikme-net', label: 'Vade +12 gün: telefonla arama' },
      { id: 'B5', offsetDays: 25, action: 'resmi_yazi', channel: 'email', tone: 'resmi', templateId: 'tpl-resmi-yazi', label: 'Vade +25 gün: resmi ödeme talebi' },
    ],
  },
  {
    segment: 'C',
    name: 'Riskli müşteriler',
    steps: [
      { id: 'C1', offsetDays: -5, action: 'mesaj', channel: 'whatsapp', tone: 'nazik', templateId: 'tpl-on-hatirlatma', label: 'Vadeden 5 gün önce hatırlatma' },
      { id: 'C2', offsetDays: 0, action: 'mesaj', channel: 'whatsapp', tone: 'net', templateId: 'tpl-vade-gunu', label: 'Vade günü hatırlatma' },
      { id: 'C3', offsetDays: 3, action: 'mesaj', channel: 'sms', tone: 'net', templateId: 'tpl-gecikme-net', label: 'Vade +3 gün: SMS gecikme bildirimi' },
      { id: 'C4', offsetDays: 7, action: 'arama', tone: 'net', templateId: 'tpl-gecikme-net', label: 'Vade +7 gün: telefonla arama' },
      { id: 'C5', offsetDays: 20, action: 'resmi_yazi', channel: 'email', tone: 'resmi', templateId: 'tpl-resmi-yazi', label: 'Vade +20 gün: resmi ödeme talebi' },
    ],
  },
  {
    segment: 'D',
    name: 'Yüksek riskli müşteriler',
    steps: [
      { id: 'D1', offsetDays: -7, action: 'mesaj', channel: 'whatsapp', tone: 'net', templateId: 'tpl-on-hatirlatma', label: 'Vadeden 7 gün önce hatırlatma' },
      { id: 'D2', offsetDays: -1, action: 'arama', tone: 'net', templateId: 'tpl-on-hatirlatma', label: 'Vadeden 1 gün önce teyit araması' },
      { id: 'D3', offsetDays: 0, action: 'mesaj', channel: 'whatsapp', tone: 'net', templateId: 'tpl-vade-gunu', label: 'Vade günü hatırlatma' },
      { id: 'D4', offsetDays: 3, action: 'arama', tone: 'net', templateId: 'tpl-gecikme-net', label: 'Vade +3 gün: telefonla arama' },
      { id: 'D5', offsetDays: 10, action: 'resmi_yazi', channel: 'email', tone: 'resmi', templateId: 'tpl-resmi-yazi', label: 'Vade +10 gün: resmi ödeme talebi' },
    ],
  },
]

export interface PlannedStep {
  step: DunningStep
  date: ISODate
  /** gecikti: tarihi geçmiş ve yapılmamış, bugun, yaklasan: ileri tarihli */
  timing: 'gecikti' | 'bugun' | 'yaklasan'
}

export function flowFor(flows: DunningFlow[], segment: Segment): DunningFlow {
  return flows.find((f) => f.segment === segment) ?? flows[0]
}

/**
 * Sıradaki adımı üretir.
 * Tarihi geçmiş birden çok adım varsa yalnızca en günceli döner (vadesi 20 gün geçmiş faturaya
 * "vade öncesi hatırlatma" göndermenin anlamı yok).
 */
export function nextDunningStep(
  flow: DunningFlow,
  invoice: Pick<Invoice, 'dueDate'>,
  today: ISODate,
  doneStepIds: string[] = [],
): PlannedStep | undefined {
  const steps = [...flow.steps].sort((a, b) => a.offsetDays - b.offsetDays)
  const overdueDays = diffDays(invoice.dueDate, today)
  const pending = steps.filter((s) => !doneStepIds.includes(s.id))
  if (!pending.length) return undefined
  const due = pending.filter((s) => s.offsetDays <= overdueDays)
  const doneMax = Math.max(-Infinity, ...steps.filter((s) => doneStepIds.includes(s.id)).map((s) => s.offsetDays))
  const current = due.filter((s) => s.offsetDays > doneMax).pop()
  if (current) {
    const date = addDays(invoice.dueDate, current.offsetDays)
    return { step: current, date: date < today ? today : date, timing: date < today ? 'gecikti' : 'bugun' }
  }
  const future = pending.find((s) => s.offsetDays > overdueDays)
  if (!future) return undefined
  return { step: future, date: addDays(invoice.dueDate, future.offsetDays), timing: 'yaklasan' }
}

export const DUNNING_ACTION_LABEL = { mesaj: 'Mesaj', arama: 'Telefonla arama', resmi_yazi: 'Resmi yazı' } as const

export type DraftHoldCode = 'aktif_soz' | 'bilgi_istegi' | 'cevap_bekliyor'

export interface DraftHold {
  code: DraftHoldCode
  message: string
}

export interface DraftHoldContext {
  promises: PaymentPromise[]
  replies: InboundReply[]
  tasks?: Task[]
  today: ISODate
}

/**
 * Ajanın bu müşteriye hatırlatma taslağı üretmemesi gereken durumlar:
 * - tarihi gelmemiş ya da bugünkü bekleyen ödeme sözü,
 * - açık bilgi isteği (ekstre, fatura kopyası, mutabakat): işlenmemiş "bilgi isteği" cevabı ya da açık mutabakat görevi,
 * - işlenmemiş herhangi bir müşteri cevabı (önce cevap okunmalı).
 */
export function draftHold(customerId: string, ctx: DraftHoldContext): DraftHold | undefined {
  const promise = ctx.promises
    .filter((p) => p.customerId === customerId && p.status === 'bekliyor' && p.promisedDate >= ctx.today)
    .sort((a, b) => (a.promisedDate < b.promisedDate ? -1 : 1))[0]
  if (promise) return { code: 'aktif_soz', message: `Aktif ödeme sözü var (${promise.promisedDate.split('-').reverse().join('.')})` }
  const open = ctx.replies.filter((r) => r.customerId === customerId && !r.handled)
  const infoReply = open.find((r) => (r.userLabel ?? r.agent.label) === 'bilgi_istegi')
  const infoTask = ctx.tasks?.find((t) => t.customerId === customerId && t.status === 'acik' && t.type === 'mutabakat')
  if (infoReply || infoTask) return { code: 'bilgi_istegi', message: 'Açık bilgi isteği var (ekstre / fatura kopyası / mutabakat)' }
  if (open.length) return { code: 'cevap_bekliyor', message: 'İşlenmemiş müşteri cevabı var' }
  return undefined
}

/** "vadeden 3 gün önce" / "vade günü" / "vade +11 gün" */
export function relativeToDue(dueDate: ISODate, on: ISODate): string {
  const d = diffDays(dueDate, on)
  return d < 0 ? `vadeden ${-d} gün önce` : d === 0 ? 'vade günü' : `vade +${d} gün`
}

/**
 * Taslağın "neden" etiketi gönderim gününe göre: adımın gün sayısı gerçek gecikmeyle
 * aynıysa adım etiketi, değilse gerçek gün + parantezde akıştaki adım.
 * Ör. "Akış B · Vade +11 gün: gecikme bildirimi (akış adımı: vade +5 gün)"
 */
export function draftReason(segment: Segment, step: DunningStep, dueDate: ISODate, sendDate: ISODate): string {
  const actual = diffDays(dueDate, sendDate)
  if (actual === step.offsetDays) return `Akış ${segment}: ${step.label}`
  const name = step.label.includes(':')
    ? step.label.split(':').slice(1).join(':').trim()
    : step.label.replace(/^(vadeden \d+ gün önce|vade günü)\s*/iu, '').toLocaleLowerCase('tr-TR') || 'hatırlatma'
  const rel = relativeToDue(dueDate, sendDate)
  const planned = step.offsetDays < 0 ? `vadeden ${-step.offsetDays} gün önce` : step.offsetDays === 0 ? 'vade günü' : `vade +${step.offsetDays} gün`
  return `Akış ${segment} · ${rel[0].toLocaleUpperCase('tr-TR')}${rel.slice(1)}: ${name} (akış adımı: ${planned})`
}
