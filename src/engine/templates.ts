/** Mesaj şablonları ve üretimi: şablon + müşteri/fatura verisi + ton */
import type { Channel, Customer, Invoice, ISODate, MessageTemplate, Tone } from '../types'
import { formatDateTR, formatTLPlain } from './text'
import { daysOverdue, openAmount } from './invoices'
import { diffDays } from './dates'

export const TONE_LABEL: Record<Tone, string> = { nazik: 'Nazik', net: 'Net', resmi: 'Resmi' }

export const DEFAULT_TEMPLATES: MessageTemplate[] = [
  {
    id: 'tpl-on-hatirlatma',
    name: 'Vade öncesi nazik hatırlatma',
    tone: 'nazik',
    subject: '{fatura_no} numaralı faturanızın vadesi yaklaşıyor',
    body:
      'Merhaba {yetkili}, {fatura_no} numaralı {tutar} tutarındaki faturanızın vadesi {vade} tarihinde doluyor. ' +
      'Ödeme planlamanıza yardımcı olması için hatırlatmak istedik. Sorunuz olursa bize her zaman ulaşabilirsiniz. İyi çalışmalar, {gonderen}',
  },
  {
    id: 'tpl-vade-gunu',
    name: 'Vade günü hatırlatma',
    tone: 'nazik',
    subject: '{fatura_no} numaralı faturanın vadesi bugün',
    body:
      'Merhaba {yetkili}, {fatura_no} numaralı {tutar} tutarındaki faturanızın vadesi bugün. ' +
      'Ödemeyi yaptıysanız bu mesajı dikkate almayınız; dekontu paylaşırsanız kayıtlarımızı hemen güncelleriz. Teşekkürler, {gonderen}',
  },
  {
    id: 'tpl-gecikme-net',
    name: 'Gecikme bildirimi (net)',
    tone: 'net',
    subject: 'Vadesi geçen ödeme: {fatura_no}',
    body:
      'Merhaba {yetkili}, {fatura_no} numaralı faturanızın vadesi {vade} tarihinde doldu ve {gecikme_gun} gündür açık. ' +
      'Kalan tutar {tutar}. Ödeme tarihini bugün içinde bizimle paylaşmanızı rica ederiz. Bir sorun varsa konuşup birlikte çözebiliriz. {gonderen}',
  },
  {
    id: 'tpl-coklu-net',
    name: 'Birden çok fatura (net)',
    tone: 'net',
    subject: 'Vadesi geçen faturalarınız hakkında',
    body:
      'Merhaba {yetkili}, cari hesabınızda vadesi geçmiş {fatura_sayisi} fatura bulunuyor: {fatura_listesi}. Toplam {tutar}. ' +
      'En eski fatura {gecikme_gun} gündür açık. Ödeme planınızı bizimle paylaşır mısınız? {gonderen}',
  },
  {
    id: 'tpl-resmi-yazi',
    name: 'Resmi ödeme talebi',
    tone: 'resmi',
    subject: 'Ödeme talebi — {musteri}',
    body:
      'Sayın {yetkili},\n\n{musteri} cari hesabında {fatura_no} numaralı faturaya ait {tutar} tutarındaki alacağımız, ' +
      '{vade} vadesinden itibaren {gecikme_gun} gündür ödenmemiştir. Söz konusu tutarın 7 gün içinde hesabımıza ödenmesini ' +
      'veya ödeme planının yazılı olarak bildirilmesini rica ederiz. Ödeme yapılmış ise bu yazıyı dikkate almayınız.\n\nSaygılarımızla,\n{gonderen}\nDeneme Ambalaj San. ve Tic. A.Ş.',
  },
  {
    id: 'tpl-resmi-coklu',
    name: 'Resmi ödeme talebi (birden çok fatura)',
    tone: 'resmi',
    subject: 'Ödeme talebi — {musteri}',
    body:
      'Sayın {yetkili},\n\n{musteri} cari hesabında vadesi geçmiş {fatura_sayisi} faturaya ait toplam {tutar} tutarındaki alacağımız ödenmemiştir:\n{fatura_satirlari}\n\n' +
      'En eski fatura {gecikme_gun} gündür açıktır. Söz konusu tutarın 7 gün içinde hesabımıza ödenmesini veya ödeme planının yazılı olarak bildirilmesini rica ederiz. ' +
      'Ödeme yapılmış ise bu yazıyı dikkate almayınız.\n\nSaygılarımızla,\n{gonderen}\nDeneme Ambalaj San. ve Tic. A.Ş.',
  },
  {
    id: 'tpl-soz-hatirlatma',
    name: 'Ödeme sözü hatırlatma',
    tone: 'nazik',
    subject: 'Ödeme sözünüz hakkında',
    body:
      'Merhaba {yetkili}, {soz_tarihi} tarihinde {tutar} ödeme yapılacağını belirtmiştiniz. Henüz hesabımıza yansımadı. ' +
      'Ödeme yapıldıysa dekontu paylaşabilir misiniz? Teşekkürler, {gonderen}',
  },
  {
    id: 'tpl-belge',
    name: 'Belge gönderimi',
    tone: 'nazik',
    subject: 'İstediğiniz belgeler',
    body:
      'Merhaba {yetkili}, talep ettiğiniz {fatura_no} numaralı fatura kopyası ve güncel cari hesap ekstresi ektedir. ' +
      'Ödeme için IBAN: TR00 0001 2009 0000 0000 0000 00 (örnek). İyi çalışmalar, {gonderen}',
  },
]

export interface MessageContext {
  customer: Customer
  invoices: Invoice[]
  today: ISODate
  sender: string
  promiseDate?: ISODate
  promiseAmount?: number
}

/** Şablondaki {yer_tutucu} alanları için değerleri üretir */
export function templateVars(ctx: MessageContext): Record<string, string> {
  const open = ctx.invoices.reduce((s, i) => s + openAmount(i), 0)
  const byDue = [...ctx.invoices].sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1))
  const oldest = byDue[0]
  const maxOverdue = ctx.invoices.reduce((m, i) => Math.max(m, daysOverdue(i, ctx.today)), 0)
  return {
    musteri: ctx.customer.name,
    yetkili: ctx.customer.contactName,
    fatura_no: oldest?.no ?? '',
    fatura_sayisi: String(ctx.invoices.length),
    // Her fatura kendi tutarıyla: "DNM…01 (12.500,00 TL), DNM…02 (2.500,00 TL)"
    fatura_listesi: byDue.map((i) => `${i.no} (${formatTLPlain(openAmount(i))})`).join(', '),
    fatura_satirlari: byDue.map((i) => `• ${i.no} · vade ${formatDateTR(i.dueDate)} · ${formatTLPlain(openAmount(i))}`).join('\n'),
    tutar: formatTLPlain(ctx.promiseAmount ?? open),
    vade: oldest ? formatDateTR(oldest.dueDate) : '',
    gecikme_gun: String(maxOverdue),
    kalan_gun: oldest ? String(Math.max(0, diffDays(ctx.today, oldest.dueDate))) : '',
    soz_tarihi: ctx.promiseDate ? formatDateTR(ctx.promiseDate) : '',
    gonderen: ctx.sender,
  }
}

export function renderTemplate(text: string, vars: Record<string, string>): string {
  return text.replace(/\{([a-z_]+)\}/g, (whole, key: string) => (key in vars ? vars[key] : whole))
}

/** Kanala göre biçim: SMS kısa, WhatsApp sade, e-posta konu satırlı */
export function adaptToChannel(body: string, channel: Channel): string {
  if (channel !== 'sms') return body
  const compact = body.replace(/\s+/g, ' ').trim()
  return compact.length > 300 ? compact.slice(0, 297).trimEnd() + '…' : compact
}

export function pickTemplate(tone: Tone, invoiceCount: number, overdue: boolean, dueToday = false): string {
  if (tone === 'resmi') return invoiceCount > 1 ? 'tpl-resmi-coklu' : 'tpl-resmi-yazi'
  if (!overdue) return dueToday ? 'tpl-vade-gunu' : 'tpl-on-hatirlatma'
  // Gecikmiş faturada "vadesi bugün" denmez; nazik ton gecikme metnini yumuşatır
  if (tone === 'nazik') return invoiceCount > 1 ? 'tpl-coklu-net' : 'tpl-gecikme-net'
  return invoiceCount > 1 ? 'tpl-coklu-net' : 'tpl-gecikme-net'
}

export interface GeneratedMessage {
  subject?: string
  body: string
  templateId: string
}

/** Şablon + veri + ton → mesaj metni */
export function generateMessage(
  ctx: MessageContext,
  tone: Tone,
  channel: Channel,
  templates: MessageTemplate[] = DEFAULT_TEMPLATES,
  templateId?: string,
): GeneratedMessage {
  const overdue = ctx.invoices.some((i) => i.dueDate < ctx.today)
  const dueToday = ctx.invoices.some((i) => i.dueDate === ctx.today)
  let id = templateId ?? pickTemplate(tone, ctx.invoices.length, overdue, dueToday)
  const find = (x: string) => templates.find((t) => t.id === x) ?? DEFAULT_TEMPLATES.find((t) => t.id === x)
  // Tek faturalık şablon birden çok faturayla kullanılırsa her faturayı yazan şablona geçilir
  const listsAll = (body: string) => /\{fatura_(listesi|satirlari)\}/.test(body)
  if (ctx.invoices.length > 1 && !listsAll(find(id)?.body ?? '')) id = tone === 'resmi' ? 'tpl-resmi-coklu' : 'tpl-coklu-net'
  const tpl = find(id) ?? templates[0]
  const vars = templateVars(ctx)
  let body = renderTemplate(tpl.body, vars)
  if (tone === 'nazik' && overdue && tpl.tone !== 'nazik') body = softenTone(body)
  return {
    subject: channel === 'email' && tpl.subject ? renderTemplate(tpl.subject, vars) : undefined,
    body: adaptToChannel(body, channel),
    templateId: tpl.id,
  }
}

function softenTone(body: string): string {
  return body
    .replace('bugün içinde bizimle paylaşmanızı rica ederiz', 'bizimle paylaşabilirseniz çok seviniriz')
    .replace('Ödeme planınızı bizimle paylaşır mısınız?', 'Uygun olduğunuzda ödeme planınızı paylaşabilir misiniz?')
}
