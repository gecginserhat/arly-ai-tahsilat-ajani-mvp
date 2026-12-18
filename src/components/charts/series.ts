/** Grafik renkleri — grafik kütüphanesinden bağımsız tutulur ki ana pakete recharts girmesin */

/** Sıralı (ordinal) tek ton rampası (lavanta → Cetacean): gecikme büyüdükçe koyulaşır; vadesi gelmemiş nötr gri */
export const AGING_COLORS: Record<string, string> = {
  vadesi_gelmemis: '#cbd5e1',
  g0_30: '#c5a6ff',
  g31_60: '#a577ff',
  g61_90: '#6f3fd3',
  g90_plus: '#2f1a66',
}

/** Kategorik sıra: 1 lavanta (fatura), 2 turuncu (söz), 3 aqua (çek) — birbirinden ve renk körlüğünde ayırt edilebilir */
export const FORECAST_SERIES = [
  { key: 'fatura', label: 'Açık faturalar', color: '#8a55f0' },
  { key: 'soz', label: 'Ödeme sözleri', color: '#f47230' },
  { key: 'cek', label: 'Çek ve senet', color: '#00b894' },
] as const

/** Raporlar: faturalanan (1. renk) ve tahsil edilen (2. renk); tahmin (1) ve gerçekleşen (2) */
export const FLOW_SERIES = [
  { key: 'invoiced', label: 'Faturalanan', color: '#8a55f0' },
  { key: 'collected', label: 'Tahsil edilen', color: '#f47230' },
] as const
export const ACCURACY_SERIES = [
  { key: 'forecast', label: 'Tahmin', color: '#8a55f0' },
  { key: 'actual', label: 'Gerçekleşen', color: '#f47230' },
] as const
/** Tek seriler için ana renk */
export const SINGLE_SERIES_COLOR = '#8a55f0'
