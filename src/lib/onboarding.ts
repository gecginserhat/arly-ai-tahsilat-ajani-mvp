/** Rehberli turun adımları ve "İlk adımlar" kontrol listesi */
import type { LucideIcon } from 'lucide-react'
import { ArrowRightLeft, ClipboardCheck, Flag, Inbox, LayoutDashboard, PanelsTopLeft, PhoneCall, Settings2 } from 'lucide-react'
import type { AuditEntry } from '../types'

export interface TourStep {
  id: string
  path: string
  /** Vurgulanacak öğenin data-tour değeri; yoksa kart ortada açılır */
  target?: string
  /** Vurgu çerçevesinin öğeden taşma payı (px); kenara yaslı öğelerde 0 */
  pad?: number
  icon: LucideIcon
  title: string
  body: string
  /** Telefonda farklı anlatım gerekiyorsa */
  mobileTitle?: string
  mobileBody?: string
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: 'ozet', path: '/', target: 'ozet', icon: LayoutDashboard,
    title: 'Ajanın sabah özeti',
    body: 'Arly her sabah tüm müşterileri tarar. Kaç işin sizi beklediğini ve önümüzdeki 30 günde beklenen nakdi burada görürsünüz. Düğmeler sizi doğrudan işe götürür.',
  },
  {
    id: 'menu', path: '/', target: 'menu', pad: 0, icon: PanelsTopLeft,
    title: 'Menü dört bölümden oluşur',
    body: 'Günlük işler her gün bakılan kuyruklardır. Takip; söz, itiraz, banka ve çekleri içerir. Kayıtlar müşteri ve faturalar, Yönetim ise rapor, ekip ve ayarlardır. Rozetteki sayı bekleyen iştir.',
    mobileTitle: 'Alt menü ve kısayollar',
    mobileBody: 'Alttaki kısayollar en sık kullanılan ekranlardır; rozetteki sayı bekleyen iştir. Tüm ekranlar için Menü’ye dokunun.',
  },
  {
    id: 'onay', path: '/onay-kuyrugu', target: 'taslaklar', icon: ClipboardCheck,
    title: 'Onay kuyruğu: en önemli ekran',
    body: 'Ajan hatırlatma taslaklarını hazırlar. Bir taslak seçin, metni okuyun; gerekirse düzenleyin ya da ton ve kanalı değiştirin. Onayladığınızda saat, sıklık, itiraz ve dil kontrolleri yapılır. Onaysız hiçbir mesaj gitmez.',
  },
  {
    id: 'cevap', path: '/gelen-cevaplar', target: 'cevaplar', icon: Inbox,
    title: 'Gelen cevaplar',
    body: 'Müşteri cevap verdiğinde ajan mesajı okur: ödeme sözü mü, itiraz mı, kısmi ödeme mi? Yakaladığı tarihi ve tutarı gösterir, bir sonraki adımı önerir. Yanlış okuduysa tek tıkla düzeltirsiniz.',
  },
  {
    id: 'arama', path: '/arama-listesi', target: 'arama', icon: PhoneCall,
    title: 'Arama listesi',
    body: 'Bugün telefonla aranması gereken müşteriler öncelik sırasıyla burada. Görüşmeden sonra sonucu kaydedin; ödeme sözü aldıysanız tarih ve tutarı girin, ajan takibi üstlenir.',
  },
  {
    id: 'banka', path: '/banka-mutabakati', target: 'banka', icon: ArrowRightLeft,
    title: 'Banka mutabakatı',
    body: 'Gelen havaleleri ajan faturalarla eşleştirir ve ne kadar emin olduğunu gösterir. Öneri doğruysa Eşleştir’e basın: fatura kapanır, o müşteriye hatırlatma gitmez.',
  },
  {
    id: 'ayarlar', path: '/ayarlar', target: 'yapay-zeka', icon: Settings2,
    title: 'Ayarlar ve yapay zekâ',
    body: 'Gönderim saatlerini ve sıklık sınırlarını Ayarlar’dan belirlersiniz. İsterseniz Claude ile taslak yazmayı ve cevap okumayı açabilirsiniz; kapalıyken her şey kural tabanlı çalışır.',
  },
  {
    id: 'bitis', path: '/', icon: Flag,
    title: 'Hazırsınız',
    body: 'Genel bakıştaki “İlk adımlar” listesi sizi beş kısa görevle yönlendirir. Bu turu üst çubuktaki ? düğmesiyle her zaman yeniden açabilirsiniz. İpucu: Ctrl K ile her yerden müşteri ve fatura arayın.',
  },
]

export interface ChecklistItem {
  id: string
  title: string
  hint: string
  path: string
  done: (audit: AuditEntry[], visited: string[]) => boolean
}

const did = (re: RegExp) => (audit: AuditEntry[]) => audit.some((a) => re.test(a.action))

export const CHECKLIST: ChecklistItem[] = [
  { id: 'taslak', title: 'Bir mesaj taslağını onaylayın ya da reddedin', hint: 'Onay kuyruğu', path: '/onay-kuyrugu', done: did(/^Taslak (onaylandı|reddedildi)/) },
  { id: 'cevap', title: 'Bir müşteri cevabını işleyin', hint: 'Gelen cevaplar', path: '/gelen-cevaplar', done: did(/^Cevap işlendi/) },
  { id: 'arama', title: 'Bir arama sonucunu kaydedin', hint: 'Arama listesi', path: '/arama-listesi', done: did(/^Arama kaydedildi/) },
  { id: 'banka', title: 'Bir banka hareketini eşleştirin', hint: 'Banka mutabakatı', path: '/banka-mutabakati', done: did(/^Banka hareketi (eşleştirildi|yok sayıldı)/) },
  { id: 'ayarlar', title: 'Gönderim kurallarına göz atın', hint: 'Ayarlar', path: '/ayarlar', done: (_a, visited) => visited.includes('/ayarlar') },
]
