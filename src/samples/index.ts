/** Uydurma örnek dosyalar uygulamanın içine gömülür; denemek için ağa bağlanılmaz. Üreten: scripts/ornek-uret.mjs */
const files = import.meta.glob<string>('./*.{csv,txt,xlsx}', { query: '?inline', import: 'default' })

export const SAMPLES: { file: string; title: string }[] = [
  { file: '01-basliksiz.csv', title: 'Başlık satırı yok' },
  { file: '02-rapor-baslikli.xlsx', title: 'Üstte rapor başlığı, altta toplam' },
  { file: '03-fatura-ve-odenen.xlsx', title: 'Tutar ve ödenen ayrı sütunda' },
  { file: '04-eski-turkce.csv', title: 'Eski Türkçe harf kodlaması' },
  { file: '05-sekmeli-utf16.txt', title: 'Karışık tarih yazımları' },
  { file: '06-dovizli.xlsx', title: 'Dövizli satırlar' },
  { file: '07-ayni-musteri.csv', title: 'Aynı müşteri farklı yazılmış' },
  { file: '08-bozuk-satirlar.csv', title: 'Okunamayan satırlar' },
  { file: '09-ingilizce-bicim.csv', title: 'İngilizce tarih ve tutar' },
  { file: '10-toplam-tutmuyor.xlsx', title: 'Toplam tutmuyor' },
  { file: '11-yeni-liste.csv', title: '1. dosyanın sonraki haftası' },
]

export async function loadSample(file: string): Promise<ArrayBuffer> {
  const url = await files[`./${file}`]()
  const [head, data] = [url.slice(0, url.indexOf(',')), url.slice(url.indexOf(',') + 1)]
  const bin = head.endsWith(';base64') ? atob(data) : decodeURIComponent(data)
  return Uint8Array.from(bin, (c) => c.charCodeAt(0)).buffer
}

export const isSampleFile = (name: string) => SAMPLES.some((s) => s.file === name)
/** Örnek gün ya da yalnız deneme dosyaları açık; gerçek liste bunlarla karışmaz */
export const isTrial = (d: { sample?: boolean; uploads: { fileName: string }[] }) => !!d.sample || (d.uploads.length > 0 && d.uploads.every((u) => isSampleFile(u.fileName)))
