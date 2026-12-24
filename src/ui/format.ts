import type { Currency } from '../engine/importer'

const nf = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
/** 1.250,00 TL · 300,00 USD. Araya bölünmeyen boşluk girer, birim alt satıra düşmez */
export const money = (n: number, c: Currency = 'TRY') => `${nf.format(n)}\u00a0${c === 'TRY' ? 'TL' : c}`
/** 25 Aralık Cuma */
export const dayName = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' })
export const CURRENCIES: Currency[] = ['TRY', 'USD', 'EUR', 'GBP']
