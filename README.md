# Arly — KOBİ'ler için yapay zekâ destekli tahsilat ajanı (MVP demo)

> **Demo modu — örnek veri.** Uygulamadaki tüm firma, kişi, fatura ve banka kayıtları hayalidir.
> Mesaj gönderimi ve banka/ERP bağlantıları **simülasyondur**. Hiçbir gerçek müşteri görüşmesi yapılmamış, gerçek firma verisi kullanılmamıştır.

## Ürün özeti

Arly, Türk KOBİ'lerinin finans ekipleri için vadesi geçen alacakları takip eden bir **tahsilat ajanıdır**.
Demo, İzmir'de ambalaj üreten hayali **Deneme Ambalaj San. ve Tic. A.Ş.**'nin 4 kişilik finans ekibini, 24 müşterisini ve son 6 aydaki ~150 faturasını kullanır.

Ajanın yaptıkları:

| İş | Nasıl |
|---|---|
| Vadesi geçen alacakları izler | Yaşlandırma, müşteri skoru (A/B/C/D segmenti), DSO ve CEI |
| Hatırlatma mesajı taslağı hazırlar | Segmente göre hatırlatma akışı + şablon + ton (nazik/net/resmî) |
| Müşteri cevaplarını okur | *ödeme sözü / itiraz / kısmi ödeme / bilgi isteği / belirsiz*; tarih ve tutarı yakalar |
| Banka hareketlerini faturalarla eşleştirir | Tutar, açıklama, gönderen adı, fatura no benzerliği → güven puanı |
| Nakit girişini tahmin eder | Açık faturalar, ödeme sözleri, çek/senet vadeleri ve müşterinin geçmiş gecikmesi |

**Karar her zaman insandadır.** Ajan hiçbir mesajı onaysız göndermez. Her onay, ret, düzenleme ve ayar değişikliği **Denetim kaydı**na yazılır.
Gönderim penceresi, haftalık mesaj sınırı, açık itiraz/söz kontrolü ve baskı içeren dil tespiti her taslağa uygulanır.

## Çalıştırma

Gerekenler: **Node.js 22** (LTS) ve npm.

```bash
npm install      # bağımlılıkları kurar (bir kez)
npm run dev      # geliştirme sunucusu → http://localhost:5173
npm test         # iş kuralı birim testleri (Vitest)
npm run build    # yayın için dist/ klasörünü üretir
npm run preview  # dist/ klasörünü yerelde dener
```

Veri tarayıcının yerel deposunda (localStorage) tutulur. Başlangıç durumuna dönmek için: **Ayarlar → Örnek veriyi sıfırla**.

### Sık karşılaşılan sorunlar

| Belirti | Yapılacak |
|---|---|
| `npm: command not found` | Node.js 22'yi kurun (nodejs.org), terminali kapatıp açın. |
| `Port 5173 is in use` | Diğer pencerede açık olan `npm run dev`'i kapatın ya da `npm run dev -- --port 5174`. |
| Ekran eski/bozuk veriyle açılıyor | Ayarlar → *Örnek veriyi sıfırla* (ya da tarayıcıda siteyi temizleyin). |

## İlk açılış: kullanım rehberi

- **Karşılama penceresi:** Arly'nin ne yaptığını üç maddede anlatır; *Turu başlat* ya da *Kendim keşfedeyim*.
- **Rehberli tur (8 adım):** Her adım ilgili ekranı açar ve anlatılan bölümü vurgular (sabah özeti, menü, onay kuyruğu, gelen cevaplar, arama listesi, banka mutabakatı, ayarlar). Telefonda alttan açılan kart olarak görünür; Esc ile kapanır, ok tuşlarıyla ilerler.
- **İlk adımlar listesi:** Genel bakışta beş kısa görev (taslak onayla, cevap işle, arama kaydet, banka hareketi eşleştir, ayarlara göz at). Görevler denetim kaydından izlenir, yapıldıkça kendiliğinden işaretlenir.
- Tur, üst çubuktaki **?** düğmesinden ve **Ayarlar → Kullanım rehberi** bölümünden yeniden açılır. Rehber durumu örnek veriden ayrı saklanır; veri sıfırlansa da tekrar çıkmaz.

## Sunum modu (jüri ve demo için)

Üst çubuktaki **Sunum** düğmesi (ya da Ayarlar → Kullanım rehberi) 6 adımlık hazır bir senaryo başlatır: onay bekleyen bir taslak → müşteri cevabı gelir → ajan cevabı okur → söz kaydedilir → bankaya havale düşer → eşleştirilince ajan sözü kapatır ve taslağı geri çeker → denetim kaydı. Ekranın köşesindeki panel her adımı anlatır; "devam" düğmesi uygulamanın gerçek işlemlerini çalıştırıp ilgili ekrana gider.

Yalnızca **müşteri cevabının gelmesi** ve **havalenin düşmesi** simülasyondur (panelde ve denetim kaydında öyle yazar). Cevabın okunması, söz kaydı, banka eşleştirmesi, sözün kapanması ve taslağın geri çekilmesi kural motoruyla gerçekten çalışır. Temiz bir gösterim için başlarken örnek veriyi sıfırlamak önerilir.

## Ekranlar

| # | Ekran | Ne işe yarar |
|---|---|---|
| 1 | Genel bakış | Ajanın sabah özeti, 30 günlük nakit beklentisi, KPI'lar, yaşlandırma, bugünün işleri |
| 2 | Onay kuyruğu | Mesaj taslaklarını düzenle, ton/kanal değiştir, uyum kontrolüyle onayla ya da reddet |
| 3 | Arama listesi | Bugün aranacak müşteriler, öncelik sırası, görüşme sonucu ve söz kaydı |
| 4 | Gelen cevaplar | Cevabın sınıflandırması, yakalanan tarih/tutar, önerilen işlem |
| 5 | Ödeme sözleri | 14 günlük takvim, tutuldu/bozuldu takibi, hatırlatma |
| 6 | İtirazlar | Açık / inceleniyor / çözüldü panosu, neden dağılımı |
| 7 | Banka mutabakatı | Eşleşme önerileri, güven puanı, toplu onay, elle eşleştirme |
| 8 | Çek ve senet | 8 haftalık vade takvimi, karşılıksız/protesto süreci, risk işaretleri |
| 9 | Müşteriler + müşteri kartı | Segment, limit kullanımı, iletişim geçmişi, notlar, sorumlu |
| 10 | Faturalar | Filtre, sıralama, ödeme geçmişi, CSV dışa aktarma |
| 11 | İçe aktarma | Excel / CSV yükleme, Logo / Mikro / Netsis benzeri örnek dosyalar, sütun eşleştirme, önizleme |
| 12 | Hatırlatma akışları | Segment başına adım planı ve düzenlenebilir mesaj şablonları |
| 13 | Raporlar | Tahsilat, DSO eğilimi, en çok geciken müşteriler, tahmin isabeti; "Arly'nin katkısı" (düzenlenmeden onaylanan taslak, durdurulan riskli mesaj, değiştirilmeden kabul edilen cevap okuması, tek tıkla hazır banka hareketi) |
| 14 | Ekip ve görevler | Kişi bazında portföy ve iş yükü, görevler, müşteri atamaları |
| 15 | Ayarlar ve uyum | Gönderim kuralları, demo kullanıcısı, uyum ilkeleri, yapay zekâ, veri sıfırlama |
| 16 | Denetim kaydı | Kim, ne zaman, ne yaptı; filtre ve CSV dışa aktarma |

Ekran görüntüleri: [`docs/ekran-goruntuleri`](docs/ekran-goruntuleri).

## Yapay zekâ katmanı (isteğe bağlı)

Varsayılan olarak **kapalıdır**; demo tamamen kural tabanlı çalışır.
**Ayarlar → Yapay zekâ ile oku/yaz** bölümüne bir Anthropic API anahtarı girilip açıldığında:

- Onay kuyruğunda **"Yapay zekâ ile yaz"**: Claude, kural tabanlı taslağı referans alarak daha doğal bir metin yazar.
- Gelen cevaplarda **"Yapay zekâ ile oku"**: Claude cevabı sınıflandırır, tarih/tutar çıkarır ve kısa gerekçe yazar.

Güvenceler:

- Yapay zekâ taslağı da **onay kuyruğunda bekler**; uyum kontrolleri aynen uygulanır.
- Taslaktaki fatura numaraları, toplam tutar ve imza kayıtlarla **otomatik karşılaştırılır**; kayıtlarda olmayan bir tutar varsa uyarı gösterilir.
- Hata, ret ya da bağlantı sorunu olursa **kural tabanlı sonuç geçerli kalır**.
- Model seçimi: Claude Opus 5.5 (varsayılan), Sonnet 5.5 ya da Haiku 5.5. Yanıtlar JSON şemasıyla alınır.

> ⚠️ **Yalnız demo içindir.** API anahtarı koda gömülü değildir; kullanıcının girdiği anahtar **yalnız o tarayıcının yerel deposunda** saklanır
> ve istekler tarayıcıdan doğrudan Anthropic API'sine gider. Gerçek bir üründe anahtar tarayıcıya verilmez, istekler şirket sunucusu üzerinden yapılır.
> Paylaşılan bilgisayarda anahtar girmeyin; işiniz bitince *Anahtarı sil* düğmesini kullanın.

## Bilinçli sınırlar

- **Mesaj gönderimi simülasyondur.** WhatsApp, e-posta ve SMS'e gerçek gönderim yapılmaz; "gönderildi" durumu yalnız ekranda görünür.
- **Banka ve ERP bağlantısı yoktur.** Banka hareketleri ve faturalar örnek veridir ya da CSV ile içe aktarılır.
- **Sunucu ve veritabanı yoktur.** Her şey tarayıcıda (localStorage) durur; kullanıcı girişi ve yetkilendirme yoktur.
- **İçe aktarma** Excel (.xlsx/.xls) ve CSV dosyalarının ilk dolu sayfasını okur; ERP'ye doğrudan bağlanmaz. Logo / Mikro / Netsis yalnız sütun adı benzerliğiyle tanınır.
- Uyum ilkeleri ürün tasarımını anlatır, **hukuki görüş değildir**; KVKK ve ticari ileti mevzuatı gerçek kullanımdan önce hukuk danışmanıyla değerlendirilmelidir.
- Tarihler cihazın bugünkü tarihine göre üretilir; demo her gün "güncel" görünür.

## Yayınlama (Vercel / Netlify)

Uygulama statik bir sitedir; adresler `#/` ile çalıştığı için ek yönlendirme ayarı gerekmez.

**Vercel**
1. Projeyi GitHub'a yükleyin.
2. vercel.com → *Add New → Project* → depoyu seçin.
3. Framework: **Vite** (otomatik algılanır). Build: `npm run build`, Output: `dist`.
4. *Deploy*. Birkaç dakika sonra `https://<proje-adı>.vercel.app` adresi hazır olur.

**Netlify**
1. Projeyi GitHub'a yükleyin.
2. app.netlify.com → *Add new site → Import an existing project* → depoyu seçin.
3. Ayarlar `netlify.toml` dosyasından okunur (build: `npm run build`, publish: `dist`).
4. *Deploy site*.

GitHub kullanmadan denemek için: `npm run build` çalıştırın ve oluşan `dist` klasörünü app.netlify.com/drop sayfasına sürükleyin.

## Teknik yapı

- Vite + React + TypeScript, Tailwind CSS, lucide-react ikonları, Recharts grafikleri
- Renk paleti: Cetacean Blue `#150A35`, Lavender `#A577FF`, Ghost White `#F5F7FC` (`src/index.css`); gradyan kullanılmaz
- Zustand (localStorage'a kalıcı durum), HashRouter
- `src/engine` — saf iş kuralı fonksiyonları (skor, akış, uyum, cevap okuma, banka eşleştirme, tahmin, içe aktarma, raporlar, yapay zekâ çıktı denetimi); `src/engine/__tests__` altında Vitest testleri
- `src/data` — örnek veri üretici (sabit tohumlu, her açılışta aynı veri)
- `src/store` — uygulama durumu ve işlemler; `src/pages` — 16 ekran; `src/components` — arayüz bileşenleri
- `src/lib/claude.ts` — Claude API çağrıları (`@anthropic-ai/sdk`, yalnız yapay zekâ açıkken yüklenir)
- `src/lib/xlsx.ts` — Excel okuma (SheetJS `xlsx`, yalnız Excel dosyası seçilince yüklenir)
