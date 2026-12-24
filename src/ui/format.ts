import type { Currency } from '../engine/importer'

const nf = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
/** 1.250,00 TL · 300,00 USD. Araya bölünmeyen boşluk girer, birim alt satıra düşmez */
export const money = (n: number, c: Currency = 'TRY') => `${nf.format(n)}\u00a0${c === 'TRY' ? 'TL' : c}`
export const CURRENCIES: Currency[] = ['TRY', 'USD', 'EUR', 'GBP']
