/**
 * Arly veri modeli. Tüm tarihler 'yyyy-aa-gg' (ISO tarih) ya da tam ISO zaman damgası metnidir.
 */

export type ISODate = string
export type ISODateTime = string

export type Channel = 'whatsapp' | 'email' | 'sms'
/** diger: kullanıcı metni kopyalayıp kendi seçtiği yerden gönderdi */
export type ContactChannel = Channel | 'phone' | 'diger'
export type Tone = 'nazik' | 'net' | 'resmi'
export type PaymentMethod = 'havale' | 'cek' | 'senet' | 'kredi_karti' | 'nakit'

export interface Payment {
  id: string
  date: ISODate
  amount: number
  method?: PaymentMethod
}

export interface Invoice {
  id: string
  no: string
  customerId: string
  issueDate: ISODate
  dueDate: ISODate
  amount: number
  description: string
  payments: Payment[]
}

export type InvoiceStatus = 'odendi' | 'kismi' | 'acik' | 'gecikmis'

export type PromiseStatus = 'bekliyor' | 'tutuldu' | 'bozuldu'

export interface PaymentPromise {
  id: string
  customerId: string
  invoiceIds: string[]
  promisedDate: ISODate
  amount: number
  createdAt: ISODateTime
  source: ContactChannel
  status: PromiseStatus
  /** Söz verilmeden önce aynı gün gelmiş ödeme; söze sayılmaz */
  paidBefore?: number
  note?: string
  createdBy: string
  /** Bozulunca açılan takip görevi */
  followUpTaskId?: string
}

export type DisputeReason = 'fiyat' | 'eksik_teslimat' | 'kalite' | 'fatura_hatasi' | 'diger'
export type DisputeStatus = 'acik' | 'inceleniyor' | 'cozuldu'

export interface Dispute {
  id: string
  customerId: string
  invoiceId: string
  reason: DisputeReason
  amount: number
  description: string
  ownerId: string
  status: DisputeStatus
  openedAt: ISODate
  resolvedAt?: ISODate
  resolution?: string
}

export interface Message {
  id: string
  customerId: string
  invoiceIds: string[]
  direction: 'giden' | 'gelen'
  channel: ContactChannel
  at: ISODateTime
  body: string
  subject?: string
  authorId?: string
}

export type ReplyLabel = 'odeme_sozu' | 'kismi_odeme' | 'itiraz' | 'odendi' | 'belirsiz'

export interface ReplyClassification {
  label: ReplyLabel
  extracted: {
    date?: ISODate
    /** Tarihin ve tutarın okunduğu kelimeler; kullanıcıya dayanak olarak gösterilir */
    dateText?: string
    amount?: number
    amountText?: string
    currency?: 'TRY' | 'USD' | 'EUR' | 'GBP'
    disputeReason?: DisputeReason
  }
  /** Kullanıcının bilmesi gereken ek durumlar */
  notes: string[]
}

export type CallOutcome = 'soz_verdi' | 'ulasilamadi' | 'itiraz' | 'tekrar_ara' | 'odedi'

export interface CallLog {
  id: string
  customerId: string
  at: ISODateTime
  byId: string
  outcome: CallOutcome
  note: string
}

export interface MessageTemplate {
  id: string
  name: string
  tone: Tone
  subject?: string
  body: string
}

export interface Settings {
  sendWindowStart: string
  sendWindowEnd: string
  weekdaysOnly: boolean
  maxMessagesPerWeek: number
  minHoursBetween: number
  senderSignature: string
}

