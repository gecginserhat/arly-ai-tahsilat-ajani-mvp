/**
 * Hayali ekip ve müşteriler. Tüm isimler, unvanlar, telefonlar ve e-postalar uydurmadır.
 * E-posta adresleri ayrılmış ".example" uzantısını kullanır.
 */
import type { ContactChannel, TeamMember } from '../types'

export const TEAM: TeamMember[] = [
  { id: 'u1', name: 'Selin Aydemir', role: 'finans_muduru', title: 'Finans Müdürü', email: 'selin.aydemir@egeambalaj.example', phone: '0232 000 10 01', initials: 'SA' },
  { id: 'u2', name: 'Burak Tunalı', role: 'tahsilat_uzmani', title: 'Tahsilat Uzmanı', email: 'burak.tunali@egeambalaj.example', phone: '0232 000 10 02', initials: 'BT' },
  { id: 'u3', name: 'Deniz Karaca', role: 'tahsilat_uzmani', title: 'Tahsilat Uzmanı', email: 'deniz.karaca@egeambalaj.example', phone: '0232 000 10 03', initials: 'DK' },
  { id: 'u4', name: 'Elif Sarıgül', role: 'muhasebe', title: 'Muhasebe Uzmanı', email: 'elif.sarigul@egeambalaj.example', phone: '0232 000 10 04', initials: 'ES' },
]

export const ROLE_LABEL = {
  finans_muduru: 'Finans müdürü',
  tahsilat_uzmani: 'Tahsilat uzmanı',
  muhasebe: 'Muhasebe',
} as const

/** Ödeme alışkanlığı profili — yalnızca örnek veri üretiminde kullanılır */
export type Profile = 'dakik' | 'hafif_gec' | 'gec' | 'kronik' | 'itirazci' | 'yeni'

export interface CustomerSeed {
  name: string
  shortName: string
  domain: string
  sector: string
  city: string
  profile: Profile
  creditLimit: number
  paymentTermDays: number
  contactName: string
  contactTitle: string
  preferredChannel: ContactChannel
  /** Çek/senet ile ödeme alışkanlığı */
  paysBy?: 'cek' | 'senet'
  sinceYear: number
  notes?: string
}

export const CUSTOMER_SEEDS: CustomerSeed[] = [
  { name: 'Kordonboyu Gıda San. ve Tic. A.Ş.', shortName: 'Kordonboyu Gıda', domain: 'kordonboyugida', sector: 'Gıda', city: 'İzmir', profile: 'dakik', creditLimit: 1_500_000, paymentTermDays: 60, contactName: 'Mert Ilgaz', contactTitle: 'Finans Müdürü', preferredChannel: 'email', sinceYear: 2016 },
  { name: 'Bornova Sütçüleri Ltd. Şti.', shortName: 'Bornova Sütçüleri', domain: 'bornovasutculeri', sector: 'Süt ürünleri', city: 'İzmir', profile: 'hafif_gec', creditLimit: 600_000, paymentTermDays: 45, contactName: 'Aylin Kırca', contactTitle: 'Muhasebe Sorumlusu', preferredChannel: 'whatsapp', sinceYear: 2019 },
  { name: 'Lavinya Kozmetik Ürünleri A.Ş.', shortName: 'Lavinya Kozmetik', domain: 'lavinyakozmetik', sector: 'Kozmetik', city: 'İstanbul', profile: 'dakik', creditLimit: 900_000, paymentTermDays: 60, contactName: 'Cem Oransay', contactTitle: 'Satın Alma Müdürü', preferredChannel: 'email', sinceYear: 2018 },
  { name: 'Gediz Ovası Tarım Ürünleri Ltd. Şti.', shortName: 'Gediz Ovası Tarım', domain: 'gedizovasi', sector: 'Tarım', city: 'Manisa', profile: 'gec', creditLimit: 400_000, paymentTermDays: 30, contactName: 'Hakan Börekçi', contactTitle: 'Şirket Ortağı', preferredChannel: 'whatsapp', paysBy: 'cek', sinceYear: 2020 },
  { name: 'Marmarin Temizlik Kimyasalları A.Ş.', shortName: 'Marmarin Kimya', domain: 'marmarinkimya', sector: 'Kimya', city: 'Kocaeli', profile: 'hafif_gec', creditLimit: 750_000, paymentTermDays: 60, contactName: 'Gizem Talay', contactTitle: 'Finans Uzmanı', preferredChannel: 'email', sinceYear: 2017 },
  { name: 'Pamukkale Zeytinyağı San. ve Tic. A.Ş.', shortName: 'Pamukkale Zeytinyağı', domain: 'pamukkalezeytin', sector: 'Gıda', city: 'Aydın', profile: 'itirazci', creditLimit: 500_000, paymentTermDays: 45, contactName: 'Okan Yelkenci', contactTitle: 'Kalite ve Satın Alma Müdürü', preferredChannel: 'email', sinceYear: 2021 },
  { name: 'Torbalı Ahşap Mobilya Ltd. Şti.', shortName: 'Torbalı Ahşap', domain: 'torbaliahsap', sector: 'Mobilya', city: 'İzmir', profile: 'kronik', creditLimit: 250_000, paymentTermDays: 30, contactName: 'Recep Demirkol', contactTitle: 'Firma Sahibi', preferredChannel: 'phone', paysBy: 'cek', sinceYear: 2022, notes: 'Geçmişte karşılıksız çek. Yeni siparişlerde peşin/teminat isteniyor.' },
  { name: 'Mersinli Narenciye İhracat A.Ş.', shortName: 'Mersinli Narenciye', domain: 'mersinlinarenciye', sector: 'Meyve ihracatı', city: 'Mersin', profile: 'hafif_gec', creditLimit: 1_000_000, paymentTermDays: 60, contactName: 'Sevda Akyol', contactTitle: 'Muhasebe Müdürü', preferredChannel: 'whatsapp', sinceYear: 2018, notes: 'Ödemeleri ihracat bedeli geldikçe yapıyor.' },
  { name: 'Çiğli Devre Elektronik Montaj Ltd. Şti.', shortName: 'Çiğli Devre', domain: 'ciglidevre', sector: 'Elektronik', city: 'İzmir', profile: 'dakik', creditLimit: 450_000, paymentTermDays: 45, contactName: 'Tolga Erkmen', contactTitle: 'Finans Sorumlusu', preferredChannel: 'email', sinceYear: 2020 },
  { name: 'Uludağ Örme Tekstil A.Ş.', shortName: 'Uludağ Örme', domain: 'uludagorme', sector: 'Tekstil', city: 'Bursa', profile: 'itirazci', creditLimit: 700_000, paymentTermDays: 60, contactName: 'Nalan Gürsoy', contactTitle: 'Satın Alma Uzmanı', preferredChannel: 'email', sinceYear: 2019 },
  { name: 'Karşıyaka Fırıncılık Unlu Mamuller Ltd. Şti.', shortName: 'Karşıyaka Fırıncılık', domain: 'ksyfirincilik', sector: 'Unlu mamuller', city: 'İzmir', profile: 'gec', creditLimit: 180_000, paymentTermDays: 30, contactName: 'İsmail Pekcan', contactTitle: 'İşletme Sahibi', preferredChannel: 'whatsapp', paysBy: 'senet', sinceYear: 2021 },
  { name: 'Aliağa Liman Kimya Depolama A.Ş.', shortName: 'Aliağa Liman Kimya', domain: 'aliagalimankimya', sector: 'Kimya lojistiği', city: 'İzmir', profile: 'dakik', creditLimit: 800_000, paymentTermDays: 60, contactName: 'Burcu Sezgin', contactTitle: 'Finans Müdürü', preferredChannel: 'email', sinceYear: 2015 },
  { name: 'Menemen Toprak Seramik San. ve Tic. A.Ş.', shortName: 'Menemen Toprak Seramik', domain: 'menementoprak', sector: 'Seramik', city: 'İzmir', profile: 'itirazci', creditLimit: 550_000, paymentTermDays: 45, contactName: 'Volkan Arıkan', contactTitle: 'Lojistik ve Satın Alma Müdürü', preferredChannel: 'whatsapp', sinceYear: 2020 },
  { name: 'Çamlık Havlu Tekstil Ltd. Şti.', shortName: 'Çamlık Havlu', domain: 'camlikhavlu', sector: 'Ev tekstili', city: 'Denizli', profile: 'hafif_gec', creditLimit: 400_000, paymentTermDays: 45, contactName: 'Derya Kumru', contactTitle: 'Muhasebe Uzmanı', preferredChannel: 'whatsapp', sinceYear: 2019 },
  { name: 'Başkent Medikal İlaç Dağıtım A.Ş.', shortName: 'Başkent Medikal', domain: 'baskentmedikal', sector: 'İlaç dağıtımı', city: 'Ankara', profile: 'dakik', creditLimit: 1_200_000, paymentTermDays: 75, contactName: 'Serkan Uyar', contactTitle: 'Tedarik Zinciri Müdürü', preferredChannel: 'email', sinceYear: 2017 },
  { name: 'Gaziemir Yedek Parça Otomotiv Ltd. Şti.', shortName: 'Gaziemir Yedek Parça', domain: 'gaziemiryp', sector: 'Otomotiv yan sanayi', city: 'İzmir', profile: 'kronik', creditLimit: 300_000, paymentTermDays: 30, contactName: 'Erdal Koçyiğit', contactTitle: 'Genel Müdür', preferredChannel: 'phone', paysBy: 'senet', sinceYear: 2021, notes: 'Protestolu senet var. Hukuk birimi bilgilendirildi.' },
  { name: 'Spil Beyaz Eşya Komponent A.Ş.', shortName: 'Spil Komponent', domain: 'spilkomponent', sector: 'Beyaz eşya', city: 'Manisa', profile: 'hafif_gec', creditLimit: 1_100_000, paymentTermDays: 60, contactName: 'Ebru Aksoylu', contactTitle: 'Muhasebe Müdürü', preferredChannel: 'email', sinceYear: 2016 },
  { name: 'Efes Kuruyemiş Gıda Ltd. Şti.', shortName: 'Efes Kuruyemiş', domain: 'efeskuruyemis', sector: 'Kuruyemiş', city: 'İzmir', profile: 'gec', creditLimit: 220_000, paymentTermDays: 30, contactName: 'Kadir Sönmez', contactTitle: 'Şirket Müdürü', preferredChannel: 'whatsapp', paysBy: 'cek', sinceYear: 2022 },
  { name: 'Konak Dijital E-Ticaret Hizmetleri A.Ş.', shortName: 'Konak Dijital', domain: 'konakdijital', sector: 'E-ticaret', city: 'İzmir', profile: 'yeni', creditLimit: 350_000, paymentTermDays: 30, contactName: 'Pelin Ateşoğlu', contactTitle: 'Operasyon Direktörü', preferredChannel: 'email', sinceYear: 2026 },
  { name: 'Ödemiş Yayla Peynircilik Ltd. Şti.', shortName: 'Ödemiş Yayla', domain: 'odemisyayla', sector: 'Süt ürünleri', city: 'İzmir', profile: 'kronik', creditLimit: 200_000, paymentTermDays: 30, contactName: 'Mustafa Yazgan', contactTitle: 'Firma Sahibi', preferredChannel: 'whatsapp', sinceYear: 2022 },
  { name: 'Trakya Parlak Deterjan San. A.Ş.', shortName: 'Trakya Parlak', domain: 'trakyaparlak', sector: 'Deterjan', city: 'Tekirdağ', profile: 'dakik', creditLimit: 950_000, paymentTermDays: 60, contactName: 'Ozan Berberoğlu', contactTitle: 'Finans Direktörü', preferredChannel: 'email', sinceYear: 2016 },
  { name: 'Bayraklı Hızlı Kargo Lojistik Ltd. Şti.', shortName: 'Bayraklı Hızlı Kargo', domain: 'bayraklihizli', sector: 'Lojistik', city: 'İzmir', profile: 'yeni', creditLimit: 150_000, paymentTermDays: 30, contactName: 'Tuğba Esen', contactTitle: 'Muhasebe Sorumlusu', preferredChannel: 'sms', sinceYear: 2026 },
  { name: 'Kemalpaşa Bahçe Meyve Suyu San. A.Ş.', shortName: 'Kemalpaşa Bahçe', domain: 'kemalpasabahce', sector: 'İçecek', city: 'İzmir', profile: 'gec', creditLimit: 650_000, paymentTermDays: 45, contactName: 'Levent Çakar', contactTitle: 'Mali İşler Müdürü', preferredChannel: 'email', sinceYear: 2018 },
  { name: 'Urla Bağevi Şarapçılık Ltd. Şti.', shortName: 'Urla Bağevi', domain: 'urlabagevi', sector: 'İçecek', city: 'İzmir', profile: 'hafif_gec', creditLimit: 160_000, paymentTermDays: 30, contactName: 'Zeynep Ulusoy', contactTitle: 'Kurucu Ortak', preferredChannel: 'whatsapp', sinceYear: 2023 },
]

export const SECTOR_PRODUCTS: Record<string, string[]> = {
  default: ['Oluklu koli (3 katlı)', 'Oluklu koli (5 katlı)', 'Baskılı karton kutu', 'Ayırıcı karton', 'Palet etiketi ve streç film'],
  Gıda: ['Baskılı gıda kolisi', 'Şişe ayırıcılı koli', 'Teşhir standı kartonu'],
  'Süt ürünleri': ['Soğuk zincir kolisi', 'Peynir teneke dış kolisi', 'Baskılı karton kutu'],
  Kozmetik: ['Lüks baskılı kutu', 'Yaldızlı ürün kutusu', 'E-ticaret gönderi kutusu'],
  Tekstil: ['Konfeksiyon kolisi', 'Askılı ürün kutusu', 'Oluklu koli (5 katlı)'],
  'Ev tekstili': ['Havlu ambalaj kutusu', 'Pencereli karton kutu'],
  'E-ticaret': ['Kendinden yapışkanlı gönderi kutusu', 'Baskılı e-ticaret kutusu'],
  İçecek: ['Şişe ayırıcılı koli', 'Altılı taşıma kutusu', 'Hediye şarap kutusu'],
  Seramik: ['Ağır yük kolisi (7 katlı)', 'Köşe koruyucu karton'],
  Elektronik: ['Antistatik ayırıcılı kutu', 'Oluklu koli (3 katlı)'],
  'Meyve ihracatı': ['İhracat meyve kasası (karton)', 'Havalandırmalı koli'],
}
