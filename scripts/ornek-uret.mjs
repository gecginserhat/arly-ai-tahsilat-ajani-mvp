/** Uydurma verilerle bozuk örnek dosyalar üretir: node scripts/ornek-uret.mjs. Gerçek işletme verisi içermez. */
import { mkdirSync, writeFileSync } from 'node:fs'
import * as XLSX from 'xlsx'

const dir = new URL('../src/samples/', import.meta.url)
mkdirSync(dir, { recursive: true })
const save = (name, data) => writeFileSync(new URL(name, dir), data)

/** Tarih hücresi: Excel seri numarası + biçim */
const d = (iso) => ({ t: 'n', v: Date.parse(iso) / 86400000 + 25569, z: 'dd.mm.yyyy' })
const n = (v, z = '#,##0.00') => ({ t: 'n', v, z })
const book = (name, sheets) => {
  const wb = XLSX.utils.book_new()
  for (const [title, rows, merges] of sheets) {
    const ws = XLSX.utils.aoa_to_sheet(rows)
    if (merges) ws['!merges'] = merges
    XLSX.utils.book_append_sheet(wb, ws, title)
  }
  save(name, XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }))
}
/** Windows-1254: Latin-1'den farklı altı Türkçe harf */
const cp1254 = (s) => Buffer.from([...s].map((c) => ({ Ğ: 0xd0, İ: 0xdd, Ş: 0xde, ğ: 0xf0, ı: 0xfd, ş: 0xfe })[c] ?? c.charCodeAt(0)))

// 1: başlık satırı yok
save('01-basliksiz.csv', `Deniz Mobilya Ltd. Şti.;DM-1001;01.10.2026;31.10.2026;18.500,00;0532 000 10 01
Poyraz Tekstil A.Ş.;PT-2040;15.10.2026;14.11.2026;42.750,50;0533 000 10 02
Lodos Ambalaj;LA-0310;05.11.2026;05.12.2026;7.200,00;0535 000 10 03
Deniz Mobilya Ltd. Şti.;DM-1017;20.11.2026;20.12.2026;9.300,00;0532 000 10 01
Meltem Kırtasiye;MK-0088;01.12.2026;15.01.2027;3.150,00;
`)

// 2: üstte rapor başlığı, araya giren ara toplam, altta genel toplam
book('02-rapor-baslikli.xlsx', [['Cari Rapor', [
  ['DENEME TİCARET - Açık Fatura Raporu'], ['Rapor tarihi', '24.12.2026'], [],
  ['Cari Kod', 'Cari Ünvan', 'Fatura No', 'Fatura Tarihi', 'Vade Tarihi', 'Kalan Tutar'],
  ['120.01.001', 'Kuzey Yapı Market', 'KY001', d('2026-09-01'), d('2026-10-01'), n(25000)],
  ['120.01.001', 'Kuzey Yapı Market', 'KY002', d('2026-10-01'), d('2026-10-31'), n(15000.75)],
  ['', 'Kuzey Yapı Market Toplamı', '', '', '', n(40000.75)],
  ['120.01.002', 'Güney Elektrik', 'GE001', d('2026-11-10'), d('2026-12-10'), n(8400)],
  ['', 'Güney Elektrik Toplamı', '', '', '', n(8400)],
  [], ['', 'GENEL TOPLAM', '', '', '', n(48400.75)],
]]])

// 3: kalan sütunu yok; fatura tutarı ve ödenen ayrı
book('03-fatura-ve-odenen.xlsx', [['Liste', [
  ['Müşteri', 'Fatura No', 'Vade', 'Fatura Tutarı', 'Ödenen'],
  ['Pınar Cam', 'PC-11', d('2026-11-01'), n(12000), n(5000)],
  ['Çınar Boya', 'CB-07', d('2026-11-15'), n(8000), ''],
  ['Ladin Orman Ürünleri', 'LO-55', d('2026-12-01'), n(6000), n(6000)],
  ['Kavak Nakliyat', 'KN-02', d('2026-12-05'), n(4000), n(4500)],
]]])

// 4: eski Türkçe Windows kodlaması
save('04-eski-turkce.csv', cp1254(`Müşteri Adı;Vade;Kalan Tutar;Telefon
Şahin Çeşitli Gıda;10.11.2026;5.600,00;0532 000 40 01
İğde Bağcılık;25.11.2026;11.250,00;0532 000 40 02
Yağmur Örgü;05.01.2027;2.480,90;0532 000 40 03
`))

// 5: UTF-16 sekmeli metin, "sep" yok, araya giren boş satırlar ve sayfa başı başlığı
save('05-sekmeli-utf16.txt', Buffer.from('\ufeff' + `FIRMA\tBELGE_NO\tTARIH\tVADE_TARIHI\tBAKIYE
Zirve Makina\tZM/1\t2026/10/05\t2026/11/05\t33000,00

FIRMA\tBELGE_NO\tTARIH\tVADE_TARIHI\tBAKIYE
Yayla Süt\tYS/9\t12 Kasım 2026\t12 Aralık 2026\t4100,25
Ova Tarım\tOT/3\t01-Ara-26\t31-Ara-26\t9900
TOPLAM\t\t\t\t47000,25
`, 'utf16le'))

// 6: dövizli satırlar; para birimi kimi satırda sütunda, kimi satırda yalnız hücre biçiminde
book('06-dovizli.xlsx', [['Dövizli', [
  ['Müşteri', 'Vade', 'Kalan', 'Döviz'],
  ['Atlas İhracat', d('2026-11-20'), n(2500), 'USD'],
  ['Atlas İhracat', d('2026-12-01'), n(30000), 'TL'],
  ['Pusula Denizcilik', d('2026-12-10'), n(1800, '#,##0.00 [$€-1]'), ''],
  ['Rota Lojistik', d('2026-12-15'), n(12500), ''],
  ['Kıta Dış Ticaret', d('2026-12-18'), n(700), 'JPY'],
  ['TOPLAM', '', n(47500), ''],
]]])

// 7: aynı müşteri farklı yazılmış, benzer ama farklı firmalar da var
save('07-ayni-musteri.csv', `Müşteri;Fatura No;Vade;Kalan
YILDIZ GIDA LTD. ŞTİ.;YG-1001;01.11.2026;10.000,00
Yıldız Gıda Ltd Şti;YG-1002;15.11.2026;5.000,00
Yıldız Gıda;YG-1003;01.12.2026;2.500,00
Yıldız İnşaat;YI-2001;05.12.2026;40.000,00
Öz-Kar Metal;OK-3001;10.11.2026;7.750,00
Özkar Metal;OK-3002;10.12.2026;1.250,00
Doğan Plastik;DP-4001;20.11.2026;6.000,00
`)

// 8: okunamayan satırlar
save('08-bozuk-satirlar.csv', `Müşteri;Fatura No;Vade;Kalan
Sedir Mobilya;SM-1;15.11.2026;4.000,00
Ardıç Halı;AH-1;31.02.2026;2.000,00
Meşe Parke;MP-1;;3.500,00
Çam Kereste;CK-1;01.12.2026;yaklaşık beş bin
Söğüt Dekor;SD-1;01.12.2026;-1.200,00
;XX-1;01.12.2026;900,00
Gürgen Kapı;GK-1;10.12.2026;1.750,00
Gürgen Kapı;GK-1;10.12.2026;1.750,00
`)

// 9: İngilizce Excel'den: ay/gün sırası, virgüllü binlik, bir satırda tırnaksız virgül
save('09-ingilizce-bicim.csv', `Müşteri,Vade,Kalan
Marti Turizm,11/30/2026,"12,500.00"
Pelikan Otel,12/05/2026,"3,200.50"
Turna Cafe,12/20/2026,"1,000.00"
Leylek Pansiyon,12/08/2026,2,750.00
`)

// 10: toplam tutmuyor, birleştirilmiş hücre, hata veren formül, ikinci sayfa
book('10-toplam-tutmuyor.xlsx', [['Alacaklar', [
  ['Müşteri', 'Vade', 'Kalan Tutar'],
  ['Bakır Isı', d('2026-10-15'), n(1234.567, 'General')],
  ['', d('2026-11-15'), n(2000)],
  ['Kalay Mutfak', d('2026-12-01'), n(5000)],
  ['Çelik Raf', d('2026-12-12'), { t: 'e', v: 0x17, w: '#REF!' }],
  ['TOPLAM', '', n(9234.57)],
], [{ s: { r: 1, c: 0 }, e: { r: 2, c: 0 } }]], ['Eski Notlar', [['Bu sayfa'], ['liste değil']]]])

// İkinci yükleme denemesi: 1 numaralı listenin bir hafta sonraki hâli
save('11-yeni-liste.csv', `Müşteri;Fatura No;Fatura Tarihi;Vade;Kalan;Telefon
Deniz Mobilya Ltd. Şti.;DM-1001;01.10.2026;31.10.2026;8.500,00;0532 000 10 01
Poyraz Tekstil A.Ş.;PT-2040;15.10.2026;14.11.2026;42.750,50;0533 000 10 02
Deniz Mobilya Ltd. Şti.;DM-1017;20.11.2026;20.12.2026;9.300,00;0532 000 10 01
Lodos Ambalaj;LA-0355;20.12.2026;20.01.2027;4.400,00;0535 000 10 03
Toplam;;;;64.950,50;
`)
