/** Çek ve senet portföyü: durum geçişleri, risk işaretleri, vade takvimi */
import type { Cheque, ChequeKind, ChequeStatus, ISODate, Segment } from '../types'
import { addDays, diffDays, parseDate, toISODate } from './dates'
import { round2 } from './invoices'
import { normalizeTR } from './text'

export const CHEQUE_KIND_LABEL: Record<ChequeKind, string> = { cek: 'Çek', senet: 'Senet' }

export const CHEQUE_STATUS_LABEL: Record<ChequeStatus, string> = {
  portfoyde: 'Portföyde',
  tahsilde: 'Tahsilde (bankada)',
  tahsil_edildi: 'Tahsil edildi',
  karsiliksiz: 'Karşılıksız',
  ciro_edildi: 'Ciro edildi',
  protestolu: 'Protestolu',
}

/** Elimizde duran, henüz paraya dönmemiş evrak */
export const isActiveCheque = (c: Pick<Cheque, 'status'>) => c.status === 'portfoyde' || c.status === 'tahsilde'
/** Sorunlu evrak */
export const isProblemCheque = (c: Pick<Cheque, 'status'>) => c.status === 'karsiliksiz' || c.status === 'protestolu'

/** İzin verilen durum geçişleri (tek yönlü iş akışı) */
export const CHEQUE_TRANSITIONS: Record<ChequeStatus, ChequeStatus[]> = {
  portfoyde: ['tahsilde', 'ciro_edildi', 'karsiliksiz'],
  tahsilde: ['tahsil_edildi', 'karsiliksiz'],
  karsiliksiz: ['protestolu', 'tahsil_edildi'],
  protestolu: ['tahsil_edildi'],
  tahsil_edildi: [],
  ciro_edildi: [],
}

export const canTransition = (from: ChequeStatus, to: ChequeStatus) => CHEQUE_TRANSITIONS[from].includes(to)

export interface ChequeFlag {
  code: 'bankaya_ver' | 'vadesi_gecti' | 'riskli_kesideci' | 'cirolu' | 'buyuk_tutar' | 'protesto_suresi'
  level: 'kritik' | 'uyari' | 'bilgi'
  text: string
}

export interface ChequeRiskContext {
  today: ISODate
  /** Evrakı veren müşterinin unvanı (keşideci karşılaştırması için) */
  customerName: string
  segment?: Segment
  /** Bu müşterinin geçmişteki karşılıksız/protestolu evrak sayısı */
  bouncedCount: number
  largeAmount?: number
}

/** Tek bir evrak için dikkat edilmesi gerekenler */
export function chequeFlags(c: Cheque, ctx: ChequeRiskContext): ChequeFlag[] {
  const flags: ChequeFlag[] = []
  const days = diffDays(ctx.today, c.dueDate)
  if (c.status === 'portfoyde' && days < 0) flags.push({ code: 'vadesi_gecti', level: 'kritik', text: `Vadesi ${-days} gün geçti, hâlâ portföyde` })
  else if (c.status === 'portfoyde' && days <= 3) flags.push({ code: 'bankaya_ver', level: 'uyari', text: days === 0 ? 'Vadesi bugün — tahsile verin' : `${days} gün içinde vade — tahsile verin` })
  if (c.status === 'karsiliksiz') {
    // Çekte protesto/karşılıksız işlemi için ibraz süresi önemlidir; senette protesto ertesi iş günlerinde çekilir
    const since = -days
    flags.push({ code: 'protesto_suresi', level: 'kritik', text: `Karşılıksız (${since} gün önce) — hukuki takip ve müşteri görüşmesi` })
  }
  if (isActiveCheque(c) && (ctx.bouncedCount > 0 || ctx.segment === 'D'))
    flags.push({ code: 'riskli_kesideci', level: 'uyari', text: ctx.bouncedCount > 0 ? `Bu müşterinin ${ctx.bouncedCount} sorunlu evrakı var` : 'Müşteri D segmentinde' })
  if (normalizeTR(c.drawer) !== normalizeTR(ctx.customerName)) flags.push({ code: 'cirolu', level: 'bilgi', text: `Müşteri çeki değil, ciro ile geldi (keşideci: ${c.drawer})` })
  if (isActiveCheque(c) && c.amount >= (ctx.largeAmount ?? 250_000)) flags.push({ code: 'buyuk_tutar', level: 'bilgi', text: 'Yüksek tutarlı evrak' })
  return flags
}

export interface ChequeWeek {
  start: ISODate
  end: ISODate
  total: number
  count: number
  ids: string[]
}

/** Aktif evrakları önümüzdeki haftalara böler; vadesi geçmiş olanlar ilk haftaya düşer */
export function chequeWeeks(cheques: Cheque[], today: ISODate, weeks = 8): ChequeWeek[] {
  const t = parseDate(today)
  const monday = toISODate(new Date(t.getFullYear(), t.getMonth(), t.getDate() - ((t.getDay() + 6) % 7)))
  const out: ChequeWeek[] = Array.from({ length: weeks }, (_, i) => ({ start: addDays(monday, i * 7), end: addDays(monday, i * 7 + 6), total: 0, count: 0, ids: [] }))
  for (const c of cheques.filter(isActiveCheque)) {
    const idx = c.dueDate < monday ? 0 : Math.floor(diffDays(monday, c.dueDate) / 7)
    if (idx < 0 || idx >= weeks) continue
    out[idx].total = round2(out[idx].total + c.amount)
    out[idx].count++
    out[idx].ids.push(c.id)
  }
  return out
}
