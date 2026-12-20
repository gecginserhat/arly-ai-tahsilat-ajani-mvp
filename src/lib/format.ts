/**
 * Türkçe biçimlendirme yardımcıları.
 * Para: 1.250.000,00 ₺ · Tarih: gg.aa.yyyy · Sayı: 1.250,5
 */
import { parseDate } from '../engine/dates'
import { demoNow } from './demoClock'

const tlFormatter = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const tl0Formatter = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 })
const numberFormatter = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 })

export function formatTL(value: number): string {
  return `${tlFormatter.format(value)} ₺`
}

/** Kuruşsuz: 1.250.000 ₺ */
export function formatTL0(value: number): string {
  return `${tl0Formatter.format(value)} ₺`
}

/** Bölünmeyen boşluk: grafik eksenlerinde "2,3 Mn" ile "₺" ayrı satırlara düşmesin */
const NB = '\u00a0'

/** Kısa gösterim, her yerde aynı boşlukla: "1,5 Mn ₺" / "845 B ₺" / "950 ₺" */
export function formatTLCompact(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return `${numberFormatter.format(value / 1_000_000).replace(/(,\d)\d*/, '$1')}${NB}Mn${NB}₺`
  if (abs >= 1_000) return `${tl0Formatter.format(value / 1_000)}${NB}B${NB}₺`
  return `${tl0Formatter.format(value)}${NB}₺`
}

export function formatNumber(value: number): string {
  return numberFormatter.format(value)
}

export function formatPercent(value: number, digits = 0): string {
  return `%${value.toLocaleString('tr-TR', { maximumFractionDigits: digits, minimumFractionDigits: digits })}`
}

/** Date veya ISO metni (yyyy-aa-gg) → gg.aa.yyyy */
export function formatDate(value: Date | string): string {
  const d = typeof value === 'string' ? parseDate(value) : value
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${dd}.${mm}.${d.getFullYear()}`
}

/** gg.aa.yyyy ss:dd */
export function formatDateTime(value: string): string {
  const d = new Date(value)
  return `${formatDate(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function formatTime(value: string): string {
  const d = new Date(value)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** "3 dk önce", "dün 14:20", "12.12.2026" */
export function formatRelative(value: string, now = demoNow()): string {
  const d = new Date(value)
  const diffMin = Math.round((now.getTime() - d.getTime()) / 60000)
  if (diffMin < 1 && diffMin > -1) return 'şimdi'
  if (diffMin > 0 && diffMin < 60) return `${diffMin} dk önce`
  const sameDay = d.toDateString() === now.toDateString()
  if (sameDay) return `bugün ${formatTime(value)}`
  const y = new Date(now)
  y.setDate(y.getDate() - 1)
  if (d.toDateString() === y.toDateString()) return `dün ${formatTime(value)}`
  return formatDate(d)
}

/** "12 Aralık 2026, Cuma" */
export function formatLongDate(d: Date): string {
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' })
}

export function plural(n: number, word: string): string {
  return `${n.toLocaleString('tr-TR')} ${word}`
}

/** İçerik alanını başa kaydırır (telefonda listeden detaya geçerken) */
export function scrollContentTop() {
  document.querySelector('main')?.parentElement?.scrollTo({ top: 0, behavior: 'smooth' })
}

/** Bugüne göre gün farkı: "bugün", "yarın", "3 gün sonra", "2 gün geçti" */
export function formatDayDistance(date: string, today: string): string {
  const [y1, m1, d1] = today.split('-').map(Number)
  const [y2, m2, d2] = date.slice(0, 10).split('-').map(Number)
  const diff = Math.round((new Date(y2, m2 - 1, d2).getTime() - new Date(y1, m1 - 1, d1).getTime()) / 86_400_000)
  if (diff === 0) return 'bugün'
  if (diff === 1) return 'yarın'
  if (diff === -1) return 'dün'
  return diff > 0 ? `${diff} gün sonra` : `${-diff} gün geçti`
}
