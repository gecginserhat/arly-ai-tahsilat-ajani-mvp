/**
 * Arly veri modeli. Tüm tarihler 'yyyy-aa-gg' (ISO tarih) ya da tam ISO zaman damgası metnidir.
 * Tutarlar KDV dahil TL'dir.
 */

export type ISODate = string
export type ISODateTime = string

export type Channel = 'whatsapp' | 'email' | 'sms'
export type ContactChannel = Channel | 'phone'
export type Tone = 'nazik' | 'net' | 'resmi'
export type Segment = 'A' | 'B' | 'C' | 'D'

export type TeamRole = 'finans_muduru' | 'tahsilat_uzmani' | 'muhasebe'

export interface TeamMember {
  id: string
  name: string
  role: TeamRole
  title: string
  email: string
  phone: string
  initials: string
}

export interface Customer {
  id: string
  /** ERP cari kodu, örn. 120.01.007 */
  code: string
  name: string
  shortName: string
  sector: string
  city: string
  taxNo: string
  contactName: string
  contactTitle: string
  phone: string
  email: string
  preferredChannel: ContactChannel
  creditLimit: number
  paymentTermDays: number
  assignedTo: string
  customerSince: ISODate
  notes?: string
}

export type PaymentMethod = 'havale' | 'cek' | 'senet' | 'kredi_karti' | 'nakit'

export interface Payment {
  id: string
  date: ISODate
  amount: number
  method: PaymentMethod
  bankTxId?: string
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

export type ChequeKind = 'cek' | 'senet'
export type ChequeStatus = 'portfoyde' | 'tahsilde' | 'tahsil_edildi' | 'karsiliksiz' | 'ciro_edildi' | 'protestolu'

export interface Cheque {
  id: string
  kind: ChequeKind
  no: string
  customerId: string
  bank?: string
  drawer: string
  amount: number
  issueDate: ISODate
  dueDate: ISODate
  status: ChequeStatus
  invoiceIds: string[]
  note?: string
}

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
  note?: string
  createdBy: string
  /** Bozulunca açılan takip görevi */
  followUpTaskId?: string
}

export type DisputeReason = 'fiyat' | 'eksik_teslimat' | 'kalite' | 'fatura_hatasi'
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

export interface BankTransaction {
  id: string
  date: ISODate
  amount: number
  description: string
  senderName: string
  bank: string
  /** Kullanıcı tarafından onaylanmış eşleşme */
  matchedInvoiceIds: string[]
  /** Eşleşme ajanın ilk önerisiyle mi, elle mi yapıldı (yalnızca uygulamada yapılan eşleşmeler) */
  matchedVia?: 'oneri' | 'elle'
  status: 'eslesmedi' | 'eslesti' | 'yok_sayildi'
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

export type DraftStatus = 'bekliyor' | 'onaylandi' | 'reddedildi' | 'planlandi' | 'geri_cekildi'

export interface Draft {
  id: string
  customerId: string
  invoiceIds: string[]
  channel: Channel
  tone: Tone
  subject?: string
  body: string
  createdAt: ISODateTime
  /** Ajanın bu taslağı neden hazırladığı, örn. "Akış: vade +7 gün" */
  reason: string
  stepId?: string
  status: DraftStatus
  decidedBy?: string
  decidedAt?: ISODateTime
  rejectReason?: string
  /** Ajan taslağı geri çektiyse nedeni (ör. ödeme geldi) */
  withdrawnReason?: string
  scheduledFor?: ISODateTime
  edited?: boolean
  aiGenerated?: boolean
  /** Yapay zekâ taslağında gerçeklerle uyuşmayan noktalar (onaylayan görür) */
  aiNotes?: string[]
}

export type ReplyLabel = 'odeme_sozu' | 'itiraz' | 'kismi_odeme' | 'bilgi_istegi' | 'belirsiz'

export interface ReplyExtraction {
  date?: ISODate
  dateText?: string
  amount?: number
  amountText?: string
  fraction?: number
  fractionText?: string
  disputeReason?: DisputeReason
}

export interface ReplyClassification {
  label: ReplyLabel
  confidence: number
  extracted: ReplyExtraction
  /** Metinde yakalanan anahtar ifadeler (vurgulamak için) */
  keywords: string[]
  suggestedAction: string
  engine: 'kural' | 'yapay_zeka'
  /** Yapay zekâ okumasında kararın kısa gerekçesi */
  rationale?: string
}

export interface InboundReply {
  id: string
  customerId: string
  channel: Channel
  receivedAt: ISODateTime
  body: string
  invoiceIds: string[]
  agent: ReplyClassification
  userLabel?: ReplyLabel
  handled: boolean
  handledAction?: string
}

export type TaskType = 'arama' | 'takip' | 'itiraz' | 'cek_senet' | 'mutabakat' | 'inceleme'

export interface Task {
  id: string
  type: TaskType
  customerId?: string
  title: string
  dueDate: ISODate
  assigneeId: string
  status: 'acik' | 'tamamlandi'
  createdAt: ISODateTime
  source: string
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

export interface AuditEntry {
  id: string
  at: ISODateTime
  actorId: string
  action: string
  entity: string
  entityId?: string
  detail: string
  /** Örnek veriyle gelen kayıt (kullanıcının yaptığı bir iş değil) */
  seeded?: boolean
}

export type DunningAction = 'mesaj' | 'arama' | 'resmi_yazi'

export interface DunningStep {
  id: string
  /** Vadeye göre gün farkı: -3 = vadeden 3 gün önce, 7 = vadeden 7 gün sonra */
  offsetDays: number
  action: DunningAction
  channel?: Channel
  tone: Tone
  templateId: string
  label: string
}

export interface DunningFlow {
  segment: Segment
  name: string
  steps: DunningStep[]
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
  aiEnabled: boolean
  apiKey: string
  aiModel: string
  currentUserId: string
  senderSignature: string
}

/** Aylık nakit tahmini ve gerçekleşen (rapor için geçmiş) */
export interface ForecastSnapshot {
  month: string
  forecast: number
  actual: number
}
