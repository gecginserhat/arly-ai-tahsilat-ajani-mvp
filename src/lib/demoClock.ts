/**
 * Demo saati: sunum her gün ve her saatte aynı akışı göstersin diye uygulama
 * hafta içi 10:30'da açılmış gibi çalışır (gönderim penceresi açık, mesajlar
 * "Gönderildi (simülasyon)" olur). Saat, açılıştan sonra gerçek zamanla ilerler.
 * Gerçek gün hafta sonuysa demo pazartesiye alınır. Üst şeritte "Demo saati" yazar.
 */
import { toISODate } from '../engine/dates'

export const DEMO_HOUR = 10
export const DEMO_MINUTE = 30

/** Gerçek tarihten demo başlangıç anını üretir (test edilebilir) */
export function demoStart(real: Date): Date {
  const d = new Date(real)
  const day = d.getDay()
  d.setDate(d.getDate() + (day === 6 ? 2 : day === 0 ? 1 : 0))
  d.setHours(DEMO_HOUR, DEMO_MINUTE, 0, 0)
  return d
}

const LOADED_AT = Date.now()
const START = demoStart(new Date(LOADED_AT))

/** Demo saatine göre "şimdi" */
export const demoNow = (): Date => new Date(START.getTime() + (Date.now() - LOADED_AT))

/** Demo saatine göre bugün (yyyy-mm-dd) */
export const demoToday = (): string => toISODate(demoNow())
