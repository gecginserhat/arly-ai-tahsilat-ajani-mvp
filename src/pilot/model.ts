import type { Currency } from '../engine/importer'
import type { ContactChannel, Dispute, Invoice, ISODate, ISODateTime, Message, PaymentPromise, Tone } from '../types'

export interface Note {
  id: string
  at: ISODateTime
  text: string
}

export interface PilotCustomer {
  id: string
  name: string
  /** Bu müşteri için listelerde görülmüş ya da kullanıcının onayladığı yazımlar (nameKey) */
  aliases: string[]
  codes: string[]
  phone: string
  email: string
  notes: Note[]
}

export interface PilotInvoice extends Invoice {
  currency: Currency
  /** Son listede yoktu; "ödendi mi?" sorusu cevap bekliyor */
  missingSince?: ISODate
}

export interface Upload {
  id: string
  at: ISODateTime
  fileName: string
  invoiceCount: number
}

export interface PilotSettings {
  businessName: string
  signature: string
  tone: Tone
}

/** Açılan ama gönderilip gönderilmediği henüz sorulmamış mesaj */
export interface PendingMessage {
  customerId: string
  invoiceIds: string[]
  channel: ContactChannel
  body: string
  at: ISODateTime
}

/** Yedek hatırlatması için; yedek dosyasına yazılmaz */
export interface BackupState {
  /** Kullanıcının indiğini onayladığı son yedek; yoksa boş */
  at: ISODateTime
  /** "Yarın hatırlat" dendiği gün; yoksa boş */
  later: ISODate
}

export interface PilotData {
  backup: BackupState
  settings: PilotSettings
  pending: PendingMessage | null
  customers: PilotCustomer[]
  invoices: PilotInvoice[]
  promises: PaymentPromise[]
  disputes: Dispute[]
  messages: Message[]
  uploads: Upload[]
  /** Uydurma örnek veri; gerçek liste yüklenince yerini ona bırakır */
  sample?: boolean
}

export const emptyData = (): PilotData => ({ settings: { businessName: '', signature: '', tone: 'nazik' }, pending: null, backup: { at: '', later: '' }, customers: [], invoices: [], promises: [], disputes: [], messages: [], uploads: [], sample: false })

/** crypto.randomUUID yalnız https'te vardır; bu her yerde çalışır */
export const makeId = (): string => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('')
