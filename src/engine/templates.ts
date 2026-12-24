/** Hatırlatma metinleri. Yalnız borcu hatırlatır; tanıtım, kampanya ya da baskı içermez. */
import type { Invoice, ISODate, MessageTemplate, Tone } from '../types'
import type { Currency } from './importer'
import { diffDays } from './dates'
import { daysOverdue, openAmount, round2 } from './invoices'
import { formatDateTR, formatMoneyPlain } from './text'

export const TONE_LABEL: Record<Tone, string> = { nazik: 'Nazik', net: 'Net', resmi: 'Resmi' }

const PAID = 'Ödeme yaptıysanız bu mesajı dikkate almayın.'

export const DEFAULT_TEMPLATES: MessageTemplate[] = [
  {
    id: 'tpl-on-hatirlatma', name: 'Vadesi yaklaşan fatura', tone: 'nazik', subject: 'Vadesi yaklaşan fatura',
    body: 'Merhaba {musteri},\n\n{fatura_yonelme} ait {tutar} ödemenin vadesi {vade} tarihinde doluyor. Hatırlatmak istedik.\n\n{imza}',
  },
  {
    id: 'tpl-vade-gunu', name: 'Vade günü', tone: 'nazik', subject: 'Vadesi bugün dolan fatura',
    body: `Merhaba {musteri},\n\n{fatura_yonelme} ait {tutar} ödemenin vadesi bugün. ${PAID}\n\n{imza}`,
  },
  {
    id: 'tpl-gecikme-nazik', name: 'Geciken fatura (nazik)', tone: 'nazik', subject: 'Ödeme hatırlatması',
    body: `Merhaba {musteri},\n\n{fatura_yonelme} ait {tutar} ödemenin vadesi {gecikme_gun} gün önce, {vade} tarihinde doldu. Uygun olduğunuzda ödeme gününü bize yazabilir misiniz?\n\n${PAID} Teşekkür ederiz.\n\n{imza}`,
  },
  {
    id: 'tpl-coklu-nazik', name: 'Geciken faturalar (nazik)', tone: 'nazik', subject: 'Ödeme hatırlatması',
    body: `Merhaba {musteri},\n\nVadesi geçmiş {fatura_sayisi} faturanız görünüyor:\n{fatura_satirlari}\n\nToplam {tutar}. Uygun olduğunuzda ödeme gününü bize yazabilir misiniz?\n\n${PAID} Teşekkür ederiz.\n\n{imza}`,
  },
  {
    id: 'tpl-gecikme-net', name: 'Geciken fatura (net)', tone: 'net', subject: 'Vadesi geçen ödeme',
    body: `Merhaba {musteri},\n\n{fatura_yonelme} ait {tutar} {gecikme_gun} gündür ödenmedi. Vadesi {vade} idi. Hangi gün ödeyeceğinizi yazmanızı rica ederiz.\n\n${PAID}\n\n{imza}`,
  },
  {
    id: 'tpl-coklu-net', name: 'Geciken faturalar (net)', tone: 'net', subject: 'Vadesi geçen ödemeler',
    body: `Merhaba {musteri},\n\nVadesi geçmiş {fatura_sayisi} faturanız ödenmedi:\n{fatura_satirlari}\n\nToplam {tutar}. Hangi gün ödeyeceğinizi yazmanızı rica ederiz.\n\n${PAID}\n\n{imza}`,
  },
  {
    id: 'tpl-resmi-yazi', name: 'Geciken fatura (resmi)', tone: 'resmi', subject: 'Ödeme hatırlatması: {musteri}',
    body: 'Sayın {musteri} yetkilisi,\n\n{fatura_yonelme} ait {tutar} tutarındaki ödeme, {vade} tarihli vadesinden bu yana {gecikme_gun} gündür kayıtlarımızda açık görünmektedir. Ödeme tarihinizi tarafımıza bildirmenizi rica ederiz.\n\nÖdeme yapılmışsa bu mesajı dikkate almayınız.\n\nSaygılarımızla,\n{imza}',
  },
  {
    id: 'tpl-resmi-coklu', name: 'Geciken faturalar (resmi)', tone: 'resmi', subject: 'Ödeme hatırlatması: {musteri}',
    body: 'Sayın {musteri} yetkilisi,\n\nVadesi geçmiş {fatura_sayisi} faturanız kayıtlarımızda açık görünmektedir:\n{fatura_satirlari}\n\nToplam {tutar}. Ödeme tarihinizi tarafımıza bildirmenizi rica ederiz.\n\nÖdeme yapılmışsa bu mesajı dikkate almayınız.\n\nSaygılarımızla,\n{imza}',
  },
  {
    id: 'tpl-soz-hatirlatma', name: 'Günü geçen söz', tone: 'nazik', subject: 'Ödeme gününüz hakkında',
    body: 'Merhaba {musteri},\n\n{soz_tarihi} için {soz_tutari} ödeme konuşmuştuk, kayıtlarımızda henüz görünmüyor. Ödediyseniz dekontu paylaşabilir misiniz? Ödemediyseniz yeni ödeme gününü yazmanızı rica ederiz.\n\n{imza}',
  },
]

type MessageInvoice = Invoice & { currency?: Currency }

export interface MessageContext {
  customer: { name: string }
  invoices: MessageInvoice[]
  today: ISODate
  /** İşletme adı ve imza; boş olabilir */
  sender: string
  /** Günü geçmiş söz varsa mesaj onu hatırlatır */
  promise?: { date: ISODate; amount: number; currency?: Currency }
}

const MAX_LINES = 10

/** Şablondaki {yer_tutucu} alanları için değerleri üretir */
export function templateVars(ctx: MessageContext): Record<string, string> {
  const byDue = [...ctx.invoices].sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1))
  const oldest = byDue[0]
  const totals = new Map<Currency, number>()
  for (const i of byDue) totals.set(i.currency ?? 'TRY', round2((totals.get(i.currency ?? 'TRY') ?? 0) + openAmount(i)))
  const lines = byDue.slice(0, MAX_LINES).map((i) => `• ${[i.no, `vade ${formatDateTR(i.dueDate)}`, formatMoneyPlain(openAmount(i), i.currency)].filter(Boolean).join(', ')}`)
  if (byDue.length > MAX_LINES) lines.push(`• ve ${byDue.length - MAX_LINES} fatura daha`)
  return {
    musteri: ctx.customer.name,
    // Fatura no olmayabilir; o zaman fatura vadesiyle anlatılır
    fatura_yonelme: oldest?.no ? `${oldest.no} numaralı faturanıza` : 'Faturanıza',
    fatura_sayisi: String(byDue.length),
    fatura_satirlari: lines.join('\n'),
    tutar: [...totals].map(([c, n]) => formatMoneyPlain(n, c)).join(' ve '),
    vade: oldest ? formatDateTR(oldest.dueDate) : '',
    gecikme_gun: String(oldest ? daysOverdue(oldest, ctx.today) : 0),
    kalan_gun: oldest ? String(Math.max(0, diffDays(ctx.today, oldest.dueDate))) : '',
    soz_tarihi: ctx.promise ? formatDateTR(ctx.promise.date) : '',
    soz_tutari: ctx.promise ? formatMoneyPlain(ctx.promise.amount, ctx.promise.currency) : '',
    imza: ctx.sender,
  }
}

export function renderTemplate(text: string, vars: Record<string, string>): string {
  return text.replace(/\{([a-z_]+)\}/g, (whole, key: string) => (key in vars ? vars[key] : whole))
}

export function pickTemplate(ctx: MessageContext, tone: Tone): string {
  if (ctx.promise && tone !== 'resmi') return 'tpl-soz-hatirlatma'
  const many = ctx.invoices.length > 1
  if (!ctx.invoices.some((i) => i.dueDate < ctx.today)) return ctx.invoices.some((i) => i.dueDate === ctx.today) ? 'tpl-vade-gunu' : 'tpl-on-hatirlatma'
  if (tone === 'resmi') return many ? 'tpl-resmi-coklu' : 'tpl-resmi-yazi'
  return `tpl-${many ? 'coklu' : 'gecikme'}-${tone}`
}

export interface GeneratedMessage {
  subject: string
  body: string
  templateId: string
}

export function generateMessage(ctx: MessageContext, tone: Tone): GeneratedMessage {
  const id = pickTemplate(ctx, tone)
  const tpl = DEFAULT_TEMPLATES.find((t) => t.id === id)!
  const vars = templateVars(ctx)
  return { subject: renderTemplate(tpl.subject ?? '', vars), body: renderTemplate(tpl.body, vars).trim(), templateId: id }
}
