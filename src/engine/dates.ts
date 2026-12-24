/** Saf tarih yardımcıları. Saat dilimi kaymasını önlemek için tüm hesaplar yerel gün başında yapılır. */
import type { ISODate } from '../types'

export const DAY_MS = 86_400_000

export function parseDate(value: ISODate | Date): Date {
  if (value instanceof Date) return new Date(value.getFullYear(), value.getMonth(), value.getDate())
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  const d = new Date(value)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

export function toISODate(d: Date): ISODate {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** Cihaz saatiyle damga (yyyy-aa-ggTss:dd:ss). UTC'ye çevrilmez; gece yarısından sonra gün kaymaz. */
export function localStamp(d: Date): string {
  const t = [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':')
  return `${toISODate(d)}T${t}`
}

export function addDays(value: ISODate | Date, days: number): ISODate {
  const d = parseDate(value)
  d.setDate(d.getDate() + days)
  return toISODate(d)
}

/** b - a, gün olarak (b sonra ise pozitif) */
export function diffDays(a: ISODate | Date, b: ISODate | Date): number {
  return Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / DAY_MS)
}

export function isWeekend(value: ISODate | Date): boolean {
  const day = parseDate(value).getDay()
  return day === 0 || day === 6
}

/** Hafta sonuna denk gelirse bir sonraki pazartesiye kaydırır */
export function nextBusinessDay(value: ISODate | Date): ISODate {
  let d = toISODate(parseDate(value))
  while (isWeekend(d)) d = addDays(d, 1)
  return d
}

export function startOfMonth(value: ISODate | Date): ISODate {
  const d = parseDate(value)
  return toISODate(new Date(d.getFullYear(), d.getMonth(), 1))
}

export function endOfMonth(value: ISODate | Date): ISODate {
  const d = parseDate(value)
  return toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0))
}

export function addMonths(value: ISODate | Date, months: number): ISODate {
  const d = parseDate(value)
  const target = new Date(d.getFullYear(), d.getMonth() + months, 1)
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
  target.setDate(Math.min(d.getDate(), last))
  return toISODate(target)
}

export const TR_WEEKDAYS = ['pazar', 'pazartesi', 'salı', 'çarşamba', 'perşembe', 'cuma', 'cumartesi']
export const TR_MONTHS = [
  'ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran',
  'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık',
]

export function isBetween(value: ISODate, from: ISODate, to: ISODate): boolean {
  return value >= from && value <= to
}
