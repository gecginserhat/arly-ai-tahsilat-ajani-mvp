import {
  Building2,
  ChartColumn,
  ClipboardCheck,
  Handshake,
  History,
  Landmark,
  LayoutDashboard,
  MessageSquareText,
  PhoneCall,
  ReceiptText,
  ScrollText,
  Settings,
  TriangleAlert,
  Upload,
  Users,
  Workflow,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  path: string
  label: string
  icon: LucideIcon
  /** Sayfa başlığının altındaki kısa açıklama */
  description: string
  /** Bu ekranın dolacağı geliştirme aşaması */
  stage: number
}

export type NavHue = 'cyan' | 'amber' | 'emerald' | 'fuchsia'

export interface NavGroup {
  title: string
  hue: NavHue
  items: NavItem[]
}

/** Grup renkleri — Tailwind sınıfları sabit metin olmalı */
/** Tüm gruplar marka paletini kullanır: koyu zeminde lavanta vurgu, gradyan yok */
const LAVENDER = {
  tile: 'bg-white/[0.06] text-brand-300',
  active: 'bg-brand-500 text-night-950',
  badge: 'bg-white/10 text-brand-100',
  activeBadge: 'bg-brand-500 text-night-950',
  bar: 'bg-brand-500',
  title: 'text-brand-300/80',
}
export const HUE_CLASSES: Record<NavHue, typeof LAVENDER> = { cyan: LAVENDER, amber: LAVENDER, emerald: LAVENDER, fuchsia: LAVENDER }

export const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Günlük işler',
    hue: 'cyan',
    items: [
      { path: '/', label: 'Genel bakış', icon: LayoutDashboard, stage: 3,
        description: 'Alacak durumu, yaşlandırma, bugünün işleri ve 30 günlük nakit tahmini.' },
      { path: '/onay-kuyrugu', label: 'Onay kuyruğu', icon: ClipboardCheck, stage: 3,
        description: 'Ajanın hazırladığı mesaj taslakları. Hiçbir mesaj onayınız olmadan gönderilmez.' },
      { path: '/arama-listesi', label: 'Arama listesi', icon: PhoneCall, stage: 3,
        description: 'Bugün aranması gereken müşteriler, öncelik sırası ve gerekçesi.' },
      { path: '/gelen-cevaplar', label: 'Gelen cevaplar', icon: MessageSquareText, stage: 3,
        description: 'Müşteri mesajları, ajanın sınıflandırması ve önerilen sonraki adım.' },
    ],
  },
  {
    title: 'Takip',
    hue: 'amber',
    items: [
      { path: '/odeme-sozleri', label: 'Ödeme sözleri', icon: Handshake, stage: 4,
        description: 'Verilen sözler, tutarlar ve durumları. Bozulan söz yeni takip adımı açar.' },
      { path: '/itirazlar', label: 'İtirazlar', icon: TriangleAlert, stage: 4,
        description: 'Fiyat, teslimat, kalite ve fatura hatası itirazları; sorumlu ve durum.' },
      { path: '/banka-mutabakati', label: 'Banka mutabakatı', icon: Landmark, stage: 4,
        description: 'Banka hareketlerini faturalarla eşleştirin; emin olunamayanları elle bağlayın.' },
      { path: '/cek-senet', label: 'Çek ve senet', icon: ScrollText, stage: 4,
        description: 'Vade takvimi, durum ve riskli evraklar.' },
    ],
  },
  {
    title: 'Kayıtlar',
    hue: 'emerald',
    items: [
      { path: '/musteriler', label: 'Müşteriler', icon: Building2, stage: 5,
        description: 'Ödeme skoru, segment, açık faturalar ve iletişim geçmişi.' },
      { path: '/faturalar', label: 'Faturalar', icon: ReceiptText, stage: 5,
        description: 'Tüm faturalar: filtreleyin, sıralayın, durumlarını izleyin.' },
      { path: '/ice-aktarma', label: 'İçe aktarma', icon: Upload, stage: 5,
        description: 'CSV/Excel dosyasından müşteri ve fatura yükleyin (Logo, Mikro, Netsis biçimleri).' },
      { path: '/hatirlatma-akislari', label: 'Hatırlatma akışları', icon: Workflow, stage: 5,
        description: 'Segmente göre hatırlatma adımları ve düzenlenebilir mesaj şablonları.' },
    ],
  },
  {
    title: 'Yönetim',
    hue: 'fuchsia',
    items: [
      { path: '/raporlar', label: 'Raporlar', icon: ChartColumn, stage: 6,
        description: 'DSO trendi, tahsilat oranı, müşteri bazında gecikme, tahmin ve gerçekleşen.' },
      { path: '/ekip', label: 'Ekip ve görevler', icon: Users, stage: 6,
        description: 'Müşteri atamaları ve açık görevler.' },
      { path: '/ayarlar', label: 'Ayarlar ve uyum', icon: Settings, stage: 6,
        description: 'Gönderim saatleri, sıklık sınırı, KVKK, yapay zekâ ve örnek veri.' },
      { path: '/denetim-kaydi', label: 'Denetim kaydı', icon: History, stage: 6,
        description: 'Kim, ne zaman, neyi onayladı veya değiştirdi.' },
    ],
  },
]

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items)

/** Telefonda alt menüde görünecek kısayollar */
export const MOBILE_TABS = ['/', '/onay-kuyrugu', '/arama-listesi', '/gelen-cevaplar']

export function hueOf(path: string): NavHue {
  return NAV_GROUPS.find((g) => g.items.some((i) => i.path === path))?.hue ?? 'cyan'
}

export function findNavItem(path: string): NavItem | undefined {
  return NAV_ITEMS.find((i) => i.path === path)
}
