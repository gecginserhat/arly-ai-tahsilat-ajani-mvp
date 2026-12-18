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
export const HUE_CLASSES: Record<NavHue, { tile: string; active: string; badge: string; activeBadge: string; bar: string; title: string }> = {
  cyan: { tile: 'bg-cyan-400/12 text-cyan-300', active: 'bg-gradient-to-br from-cyan-400 to-sky-500 text-white shadow-lg shadow-cyan-500/40', badge: 'bg-cyan-400/15 text-cyan-200', activeBadge: 'bg-cyan-300 text-night-950', bar: 'from-cyan-300 to-sky-500', title: 'text-cyan-300/80' },
  amber: { tile: 'bg-amber-400/12 text-amber-300', active: 'bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-lg shadow-orange-500/40', badge: 'bg-amber-400/15 text-amber-200', activeBadge: 'bg-amber-300 text-night-950', bar: 'from-amber-300 to-orange-500', title: 'text-amber-300/80' },
  emerald: { tile: 'bg-emerald-400/12 text-emerald-300', active: 'bg-gradient-to-br from-emerald-400 to-teal-500 text-white shadow-lg shadow-emerald-500/40', badge: 'bg-emerald-400/15 text-emerald-200', activeBadge: 'bg-emerald-300 text-night-950', bar: 'from-emerald-300 to-teal-500', title: 'text-emerald-300/80' },
  fuchsia: { tile: 'bg-fuchsia-400/12 text-fuchsia-300', active: 'bg-gradient-to-br from-fuchsia-400 to-violet-500 text-white shadow-lg shadow-fuchsia-500/40', badge: 'bg-fuchsia-400/15 text-fuchsia-200', activeBadge: 'bg-fuchsia-300 text-night-950', bar: 'from-fuchsia-300 to-violet-500', title: 'text-fuchsia-300/80' },
}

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
