/**
 * Yapay zekâ katmanının saf kısmı: istem metinleri, JSON şemaları ve modelden
 * gelen çıktının denetimi. Ağ çağrısı burada yapılmaz (bkz. src/lib/claude.ts).
 * Model ne yazarsa yazsın sonuç yine insan onayından geçer; burada ayrıca
 * uydurma tutar, eksik fatura numarası ve geçersiz tarih gibi hatalar yakalanır.
 */
import type { Channel, DisputeReason, ISODate, ReplyClassification, ReplyLabel, Tone } from '../types'
import { diffDays } from './dates'
import { openAmount } from './invoices'
import { suggestAction } from './replyParser'
import { adaptToChannel, type MessageContext } from './templates'
import { formatDateTR, formatTLPlain } from './text'

export const AI_MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', hint: 'En yetenekli · varsayılan' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', hint: 'Hızlı ve dengeli' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', hint: 'En hızlı ve en ekonomik' },
] as const

export const DEFAULT_AI_MODEL = 'claude-opus-5-5'

const LABELS: ReplyLabel[] = ['odeme_sozu', 'itiraz', 'kismi_odeme', 'bilgi_istegi', 'belirsiz']
const REASONS: DisputeReason[] = ['fiyat', 'eksik_teslimat', 'kalite', 'fatura_hatasi']

const nullable = (schema: Record<string, unknown>) => ({ anyOf: [schema, { type: 'null' }] })

// ───────────────────────── Cevap sınıflandırma ─────────────────────────

export const CLASSIFY_SYSTEM = `Bir Türk KOBİ'sinin tahsilat ekibi için müşteri cevaplarını okuyorsun.
Görevin, müşterinin vadesi geçmiş faturalarla ilgili gönderdiği mesajı sınıflandırmak ve içindeki bilgileri çıkarmaktır.

Etiketler:
- odeme_sozu: Müşteri borcun tamamını belirli ya da belirsiz bir zamanda ödeyeceğini söylüyor.
- kismi_odeme: Müşteri borcun yalnız bir kısmını (tutar veya oran) ödeyeceğini söylüyor.
- itiraz: Müşteri faturaya, fiyata, teslimata ya da kaliteye itiraz ediyor; ödeme bu yüzden duruyor.
- bilgi_istegi: Müşteri fatura kopyası, ekstre, IBAN gibi bir bilgi ya da belge istiyor.
- belirsiz: Net bir taahhüt, itiraz veya talep yok (ör. "bakarız", "muhasebeye ilettim").

Kurallar:
- Yalnız mesajda yazanı kullan; tarih ya da tutar uydurma. Mesajda yoksa null ver.
- Tarihleri bugünün tarihine göre YYYY-AA-GG biçimine çevir ("cuma", "ay sonu", "15'inde" gibi).
- Tutarı sayı olarak ver (1.250,50 TL → 1250.5). Oran varsa ("yarısı", "%30") fraction alanına 0-1 arası yaz.
- keywords alanına sınıflandırmayı belirleyen ifadeleri mesajda geçtiği haliyle, birebir kopyala.
- confidence 0 ile 1 arasında, ne kadar emin olduğunu gösterir. Mesaj çok anlamlıysa düşük ver.
- rationale alanında kararını tek kısa Türkçe cümleyle açıkla.`

export const CLASSIFY_SCHEMA = {
  type: 'object',
  properties: {
    label: { type: 'string', enum: LABELS },
    confidence: { type: 'number' },
    date: nullable({ type: 'string', description: 'YYYY-MM-DD' }),
    amount: nullable({ type: 'number' }),
    fraction: nullable({ type: 'number' }),
    disputeReason: nullable({ type: 'string', enum: REASONS }),
    keywords: { type: 'array', items: { type: 'string' } },
    rationale: { type: 'string' },
  },
  required: ['label', 'confidence', 'date', 'amount', 'fraction', 'disputeReason', 'keywords', 'rationale'],
  additionalProperties: false,
} as const

export interface ClassifyInput {
  body: string
  today: ISODate
  customerName: string
  openAmount?: number
  invoiceNos: string[]
}

export function buildClassifyPrompt(x: ClassifyInput): string {
  return [
    `Bugünün tarihi: ${x.today} (${formatDateTR(x.today)})`,
    `Müşteri: ${x.customerName}`,
    x.invoiceNos.length ? `İlgili faturalar: ${x.invoiceNos.join(', ')}` : null,
    x.openAmount ? `Açık bakiye: ${formatTLPlain(x.openAmount)}` : null,
    '',
    'Müşterinin mesajı:',
    '"""',
    x.body,
    '"""',
  ]
    .filter((l) => l !== null)
    .join('\n')
}

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/

function validISODate(s: unknown): s is ISODate {
  if (typeof s !== 'string' || !ISO_RE.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
}

/**
 * Modelin JSON çıktısını uygulamanın sınıflandırma yapısına çevirir.
 * Geçersiz alanlar düşürülür; mesajda geçmeyen anahtar kelimeler atılır.
 * Çıktı kullanılamazsa undefined döner (çağıran kural tabanlı sonuca döner).
 */
export function toClassification(raw: unknown, x: ClassifyInput): (ReplyClassification & { rationale?: string }) | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  if (!LABELS.includes(r.label as ReplyLabel)) return undefined
  const label = r.label as ReplyLabel

  const extracted: ReplyClassification['extracted'] = {}
  if (validISODate(r.date)) {
    extracted.date = r.date
    extracted.dateText = formatDateTR(r.date)
  }
  if (typeof r.amount === 'number' && Number.isFinite(r.amount) && r.amount > 0) {
    extracted.amount = Math.round(r.amount * 100) / 100
    extracted.amountText = formatTLPlain(extracted.amount)
  }
  if (typeof r.fraction === 'number' && r.fraction > 0 && r.fraction < 1) {
    extracted.fraction = r.fraction
    extracted.fractionText = `%${Math.round(r.fraction * 100)}`
    if (!extracted.amount && x.openAmount) extracted.amount = Math.round(x.openAmount * r.fraction * 100) / 100
  }
  if (label === 'itiraz' && REASONS.includes(r.disputeReason as DisputeReason)) extracted.disputeReason = r.disputeReason as DisputeReason

  const lowerBody = x.body.toLocaleLowerCase('tr-TR')
  const keywords = Array.isArray(r.keywords)
    ? [...new Set(r.keywords.filter((k): k is string => typeof k === 'string' && k.trim().length > 1 && lowerBody.includes(k.toLocaleLowerCase('tr-TR'))))].slice(0, 8)
    : []

  const conf = typeof r.confidence === 'number' && Number.isFinite(r.confidence) ? r.confidence : 0.6
  return {
    label,
    confidence: Math.round(Math.min(0.99, Math.max(0.05, conf)) * 100) / 100,
    extracted,
    keywords,
    suggestedAction: suggestAction(label, extracted),
    engine: 'yapay_zeka',
    rationale: typeof r.rationale === 'string' ? r.rationale.slice(0, 300) : undefined,
  }
}

// ───────────────────────── Mesaj taslağı ─────────────────────────

const TONE_GUIDE: Record<Tone, string> = {
  nazik: 'Nazik ve ilişkiyi koruyan; hatırlatma gibi, suçlayıcı değil.',
  net: 'Net ve profesyonel; ödeme tarihini açıkça isteyen ama saygılı.',
  resmi: 'Resmî yazışma dili; kurumsal, ölçülü, duygusal ifadesiz.',
}

const CHANNEL_GUIDE: Record<Channel, string> = {
  email: 'E-posta: konu satırı yaz; selamlama, kısa paragraflar ve imza olsun.',
  whatsapp: 'WhatsApp: kısa ve sade; 3-5 cümle, konu satırı yok (subject null).',
  sms: 'SMS: en fazla 300 karakter, tek paragraf, konu satırı yok (subject null).',
}

export const DRAFT_SYSTEM = `Bir Türk KOBİ'sinin tahsilat ekibi için müşteriye gidecek ödeme hatırlatma mesajı taslağı yazıyorsun.
Taslak gönderilmeden önce bir insan tarafından okunup onaylanacak.

Kurallar:
- Türkçe yaz, "siz" diliyle hitap et.
- Yalnız verilen bilgileri kullan. Fatura numarası, tutar ve tarihleri verildiği gibi, değiştirmeden yaz; yeni rakam uydurma.
- Toplam tutarı ve tüm fatura numaralarını mesajda mutlaka geçir.
- Tehdit, baskı ve hukuki yaptırım ima eden ifadeler kullanma (icra, haciz, mahkeme, avukat, kara liste, son uyarı, yasal süreç gibi).
- Pazarlama ya da kampanya içeriği ekleme; mesaj yalnız mevcut borçla ilgili bilgilendirme olsun.
- Ödeme yapıldıysa dikkate alınmamasını rica eden kısa bir cümle ekle.
- Gönderen imzasını verildiği gibi kullan.`

export const DRAFT_SCHEMA = {
  type: 'object',
  properties: {
    subject: nullable({ type: 'string' }),
    body: { type: 'string' },
  },
  required: ['subject', 'body'],
  additionalProperties: false,
} as const

export function draftFacts(ctx: MessageContext) {
  const rows = ctx.invoices.map((i) => ({ no: i.no, due: i.dueDate, open: openAmount(i), late: diffDays(i.dueDate, ctx.today) }))
  const total = Math.round(rows.reduce((s, r) => s + r.open, 0) * 100) / 100
  return { rows, total }
}

export function buildDraftPrompt(ctx: MessageContext, tone: Tone, channel: Channel, reference: string): string {
  const { rows, total } = draftFacts(ctx)
  return [
    `Bugün: ${formatDateTR(ctx.today)}`,
    `Müşteri: ${ctx.customer.name}`,
    `Yetkili: ${ctx.customer.contactName} (${ctx.customer.contactTitle})`,
    'Faturalar:',
    ...rows.map((r) => `- ${r.no} · vade ${formatDateTR(r.due)} · açık tutar ${formatTLPlain(r.open)}${r.late > 0 ? ` · ${r.late} gün gecikmiş` : r.late === 0 ? ' · vadesi bugün' : ` · vadesine ${-r.late} gün var`}`),
    `Toplam açık tutar: ${formatTLPlain(total)}`,
    `Gönderen imzası: ${ctx.sender}`,
    '',
    `Ton: ${TONE_GUIDE[tone]}`,
    `Kanal: ${CHANNEL_GUIDE[channel]}`,
    '',
    'Kural tabanlı şablonun ürettiği taslak (bilgileri buradan doğrulayabilirsin, dilini daha doğal hale getir):',
    '"""',
    reference,
    '"""',
  ].join('\n')
}

/** TL tutarlarını metinden yakalar (1.250,00 TL / 1250 TL / ₺1.250) */
function amountsIn(text: string): number[] {
  const out: number[] = []
  const re = /(?:₺\s?)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?\s?(?:TL|₺)|₺\s?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?/giu
  for (const m of text.matchAll(re)) {
    const int = (m[1] ?? m[3] ?? '').replace(/\./g, '')
    const dec = m[2] ?? m[4] ?? '0'
    if (int) out.push(Number(`${int}.${dec.padEnd(2, '0')}`))
  }
  return out
}

/**
 * Modelin yazdığı taslağı gerçeklerle karşılaştırır.
 * Uyarılar onay ekranında gösterilir; onaylayan kişi görmeden mesaj gitmez.
 */
export function factCheckDraft(body: string, ctx: MessageContext): string[] {
  const { rows, total } = draftFacts(ctx)
  const notes: string[] = []
  const missing = rows.filter((r) => !body.includes(r.no)).map((r) => r.no)
  if (missing.length) notes.push(`Metinde geçmeyen fatura numarası: ${missing.join(', ')}`)
  const allowed = new Set([total, ...rows.map((r) => r.open)].map((n) => Math.round(n * 100)))
  const found = amountsIn(body)
  if (!found.some((n) => Math.round(n * 100) === Math.round(total * 100))) notes.push(`Toplam tutar (${formatTLPlain(total)}) metinde birebir geçmiyor`)
  const foreign = found.filter((n) => !allowed.has(Math.round(n * 100)))
  if (foreign.length) notes.push(`Kayıtlarda olmayan tutar: ${[...new Set(foreign)].map(formatTLPlain).join(', ')}`)
  if (!body.includes(ctx.sender)) notes.push('Gönderen imzası metinde yok')
  return notes
}

export function toDraft(raw: unknown, ctx: MessageContext, channel: Channel): { subject?: string; body: string; notes: string[] } | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  if (typeof r.body !== 'string' || r.body.trim().length < 20) return undefined
  const body = adaptToChannel(r.body.trim(), channel)
  const subject = channel === 'email' && typeof r.subject === 'string' && r.subject.trim() ? r.subject.trim().slice(0, 140) : undefined
  return { subject, body, notes: factCheckDraft(body, ctx) }
}
