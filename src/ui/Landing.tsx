import type { ReactNode } from 'react'
import { money } from './format'
import { go } from './route'

/** Açılış: liste yüklenmeden önce görülen tek sayfa */
export function Landing({ upload, onSample }: { upload: ReactNode; onSample: () => void }) {
  return (
    <>
      <h1>Bugün kimi, neden arayacağınızı görün</h1>
      <p className="lead">Vadeli satış yapan işletmeler için. Açık fatura listenizi yükleyin, Arly vadesi geçen müşterileri sıraya koysun.</p>
      <button className="go wide" onClick={onSample}>Örnek listeyle dene</button>
      {upload}
      <p className="small">Excel ya da CSV. Müşteri adı, vade ve kalan tutar yeterli. Üyelik yok.</p>

      <figure className="shot">
        <div className="open">
          <span className="name">Deniz Mobilya</span>
          <span className="sums">{money(27800)}</span>
          <span className="late">34 gün gecikti</span>
          <p className="why">Dün için ödeme sözü vermişti, ödeme görünmüyor.</p>
        </div>
        <figcaption className="small">Bugün ekranından bir satır. Firma uydurma.</figcaption>
      </figure>

      <h2>Ne yapar?</h2>
      <ol className="steps">
        <li><b>Sıralar.</b> Vadesi geçen müşterilerden en öncelikli 10 tanesini, sebebiyle gösterir.</li>
        <li><b>Mesajı hazırlar.</b> Hatırlatma metni kendi WhatsApp'ınızda açılır, siz gönderirsiniz.</li>
        <li><b>Sözü takip eder.</b> Gelen cevabı yapıştırırsınız. Söz günü geçer de ödeme görünmezse müşteri en üste döner.</li>
      </ol>

      <h2>Listeniz nerede kalır?</h2>
      <p>Yalnız bu cihazdaki tarayıcıda. Dosyanız hiçbir yere yüklenmez, sayfa dışarıya veri gönderemez. Mesajı WhatsApp'ta açtığınızda yalnız o metin WhatsApp'a geçer.</p>
      <p>Tarayıcı verisi silinirse liste de silinir. Bu yüzden ilk listeden sonra ve haftada bir yedek almanızı hatırlatır.</p>

      <h2>Neyi yapmaz?</h2>
      <ul className="nots">
        <li>Sizin yerinize mesaj göndermez, arama yapmaz.</li>
        <li>WhatsApp'ınızı ya da banka hesabınızı görmez. Cevabı ve gelen ödemeyi siz işaretlersiniz.</li>
        <li>Muhasebe programınızın yerine geçmez, ona bağlanmaz.</li>
        <li>Telefonla bilgisayar arasında eşitleme yapmaz. Yedek dosyasıyla taşırsınız.</li>
        <li>Hukuki takip yapmaz, tehdit içeren mesajı açmaz.</li>
      </ul>

      <h2>Daha önce kullandınız mı?</h2>
      <button className="second" onClick={() => go('ayarlar')}>Yedekten geri yükle</button>
    </>
  )
}
