/**
 * İçe aktarma ekranında denenebilecek örnek dosyalar. Sütun adları yaygın Türk ön muhasebe/ERP
 * dışa aktarımlarına BENZER şekilde hazırlanmıştır; hiçbiri gerçek bir yazılımın birebir formatı değildir.
 * Tüm firma ve tutarlar hayalidir. Tarihler bugüne göre üretilir.
 */
import { addDays } from '../engine/dates'
import type { ImportKind } from '../engine/importer'

const tr = (iso: string) => iso.split('-').reverse().join('.')

export interface ImportSample {
  id: string
  kind: ImportKind
  label: string
  hint: string
  filename: string
  build: (today: string) => string
}

export const IMPORT_SAMPLES: ImportSample[] = [
  {
    id: 'logo',
    kind: 'fatura',
    label: 'Logo benzeri fatura listesi',
    hint: 'Noktalı virgül ayraçlı, "Cari Hesap Kodu / Fiş No" başlıkları',
    filename: 'ornek-logo-benzeri-faturalar.csv',
    build: (t) =>
      [
        'Cari Hesap Kodu;Cari Hesap Ünvanı;Fiş No;Tarih;Vade Tarihi;Tutar;Açıklama',
        `120.01.001;Kordonboyu Gıda San. ve Tic. A.Ş.;EGI2026900101;${tr(addDays(t, -6))};${tr(addDays(t, 24))};48.360,00;Oluklu koli 5 kat`,
        `120.01.003;Lavinya Kozmetik Ürünleri A.Ş.;EGI2026900102;${tr(addDays(t, -40))};${tr(addDays(t, -10))};21.540,00;Baskılı kutu`,
        `120.01.101;Yelken Deniz Ürünleri Ltd. Şti.;EGI2026900103;${tr(addDays(t, -35))};${tr(addDays(t, -5))};33.912,50;Strafor kutu (örnek firma)`,
        `120.01.101;Yelken Deniz Ürünleri Ltd. Şti.;EGI2026900104;${tr(addDays(t, -3))};${tr(addDays(t, 27))};18.000,00;Kapak etiketi`,
        `120.01.102;Gökçeada Organik Tarım Koop.;EGI2026900105;${tr(addDays(t, -2))};${tr(addDays(t, 58))};9.870,00;Meyve kasası`,
        `120.01.024;Urla Bağevi Şarapçılık Ltd. Şti.;EGI2026900106;31.13.2026;${tr(addDays(t, 30))};12.400,00;Hatalı tarih örneği`,
      ].join('\r\n'),
  },
  {
    id: 'mikro',
    kind: 'fatura',
    label: 'Mikro benzeri cari hareket',
    hint: 'Alt çizgili alan adları (cari_kod, evrak_no, meblag)',
    filename: 'ornek-mikro-benzeri-cari.csv',
    build: (t) =>
      [
        'cari_kod;cari_unvan;evrak_no;evrak_tarihi;vade_tarihi;meblag;aciklama',
        `120.01.103;Akdeniz Baharat Ltd. Şti.;MKR-26-0451;${tr(addDays(t, -20))};${tr(addDays(t, 10))};27.300,00;Doypack ambalaj`,
        `120.01.103;Akdeniz Baharat Ltd. Şti.;MKR-26-0452;${tr(addDays(t, -50))};${tr(addDays(t, -20))};14.650,75;Doypack ambalaj`,
        `120.01.012;Aliağa Liman Kimya Depolama A.Ş.;MKR-26-0453;${tr(addDays(t, -9))};${tr(addDays(t, 21))};66.000,00;IBC koruma ambalajı`,
      ].join('\r\n'),
  },
  {
    id: 'netsis',
    kind: 'fatura',
    label: 'Netsis benzeri dışa aktarım',
    hint: 'Büyük harf başlıklar, tarih yyyy-aa-gg',
    filename: 'ornek-netsis-benzeri.csv',
    build: (t) =>
      [
        'CARI_KOD;CARI_ISIM;BELGE_NO;TARIH;VADE_TARIHI;TUTAR;ACIKLAMA',
        `120.01.104;Bergama Halı Dokuma Ltd. Şti.;NTS2026000781;${addDays(t, -15)};${addDays(t, 15)};41.220,00;Rulo ambalaj filmi`,
        `120.01.104;Bergama Halı Dokuma Ltd. Şti.;NTS2026000782;${addDays(t, -45)};${addDays(t, -15)};19.990,00;Rulo ambalaj filmi`,
      ].join('\r\n'),
  },
  {
    id: 'banka',
    kind: 'banka',
    label: 'Banka hesap ekstresi',
    hint: 'İşlem tarihi, açıklama, gönderen, tutar (çıkışlar atlanır)',
    filename: 'ornek-banka-ekstresi.csv',
    build: (t) =>
      [
        'İşlem Tarihi;Açıklama;Gönderen;Tutar;Bakiye',
        `${tr(addDays(t, -1))};HAVALE DNM2026 FT ODEMESI;URLA BAGEVI SARAPCILIK LTD;12.400,00;1.402.330,10`,
        `${tr(addDays(t, -1))};EFT GELEN CARI ODEME;MENEMEN TOPRAK SERAMIK;25.000,00;1.414.730,10`,
        `${tr(t)};KIRA ODEMESI;DENEME AMBALAJ;-45.000,00;1.369.730,10`,
        `${tr(t)};FAST ODEME;E. KAYA;3.250,00;1.372.980,10`,
      ].join('\r\n'),
  },
]
