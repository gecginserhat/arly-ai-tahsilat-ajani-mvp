# Arly Pilot — Aşama 0: durum ve plan

Bu belge yalnız `pilot` dalındadır. `pilot` dalı `main`'e birleştirilmez.

## Bugünkü durum
- Testler: 18 dosyada 172 test geçti. Derleme hatasız.
- `callList` için hiç test yok; pilotta yazılacak.

## Alınacaklar (`src/engine`)
| Dosya | Pilotta işi |
|---|---|
| `importer` | Dosya ayracı, sütun eşleme, tarih ve tutar okuma |
| `callList` | Bugün kimin aranacağı ve sebebi |
| `replyParser` | Gelen cevaptan söz, itiraz, tarih, tutar okuma |
| `promises` | Söz tutuldu mu, geçti mi |
| `templates` | Mesaja müşteri ve fatura bilgisi yerleştirme |
| `compliance` | Tehdit dili ve sıklık denetimi |
| `dates`, `invoices`, `text` | Yukarıdakilerin kullandığı yardımcılar |

`src/types.ts` içinden yalnız bu dosyaların ihtiyaç duyduğu tipler, testlerden yalnız ilgili olanlar kalır.

## Dışarıda kalanlar
- Bütün ekranlar, menü, sayfa düzeni, stil dosyası, karşılama turu ve sunum modu
- 24 örnek müşteri, demo saati, `arly-demo` verisi
- `ai` ve `lib/claude`: harici yapay zekâ çağrısı ve anahtar ekranı
- `bankMatch`, `cheques`, `dunning`, `forecast`, `impact`, `metrics`, `reconcile`, `reports`, `scoring`
- `@anthropic-ai/sdk` ve `recharts` kütüphaneleri. Yeni kütüphane eklenmez.

## Denemede bulunan sorunlar
Hepsi uydurma veriyle, 24.12.2026 tarihi için çalıştırılarak görüldü.

| # | Girdi | Şimdiki sonuç | Olması gereken | Aşama |
|---|---|---|---|---|
| 1 | Excel hücresinde 1234,567 (ham değer `1234.567`) | 1.234.567 TL | 1.234,57 TL | 1 |
| 2 | "Fatura Tutarı", "Ödenen", "Kalan" sütunları | Fatura tutarını alıyor | Kalanı almalı | 1 |
| 3 | "Bakiye" ya da "Firma" başlığı | Tanımıyor | Tanımalı | 1 |
| 4 | "Yıldız Gıda" ve "Yıldız İnşaat" | Benzerlik 1,00 (aynı firma gibi) | Kullanıcıya sormalı | 1 |
| 5 | `2026/12/15`, `15 Aralık 2026` | Okunmuyor | Okunmalı | 1 |
| 6 | Geçmişi olmayan müşteri, 100.000 TL, 10 gün gecikme | Listeye girmiyor (33 puan, eşik 35) | Listeye girmeli | 2 |
| 7 | Sebep metni | Tutar küçük de olsa "bakiye yüksek" | Gerçek veriye dayanmalı | 2 |
| 8 | Yetkili adı ve fatura no boş | "Merhaba , numaralı faturanızın…" | Boş alan cümleyi bozmamalı | 2 |
| 9 | Resmi mesaj | Altında demo firmasının adı yazıyor | Ayarlardaki işletme adı | 2 |
| 10 | Büyük harfle "İcra" | Tehdit denetiminden geçiyor | Yakalanmalı | 2 |
| 11 | "cuma günü ödeyemeyeceğim" | Ödeme sözü | Söz sayılmamalı | 3 |
| 12 | "Cuma günü yatırırım", "yarin gonderirim" | Belirsiz | Ödeme sözü | 3 |
| 13 | Dün geçen söz | Bir gün sessiz bekliyor | Ertesi gün en üste dönmeli | 3 |

Kurallar baştan yazılmaz; bu noktalar `pilot` dalında küçük düzeltmelerle ve her biri için testle giderilir.

## Varsayılan kararlar
1. `pilot` dalından eski ekranlar silinir, yalnız `src/engine` kalır. Eski demo `main`'de olduğu gibi durur.
2. İtiraz bir faturaya bağlanırsa o fatura için, bağlanmazsa müşterinin tamamı için hatırlatma durur.
3. Söz günü müşteri henüz listede görünmez; ertesi gün en üste çıkar.
4. Dövizli satır alınır ama ayrı toplanır; TL toplamına ve TL sıralamasına girmez.

## Aşama 1 sonucu
Yukarıdaki dört karar onaylandı ve uygulandı. 1–5 numaralı sorunlar giderildi, her birinin testi var.
- Zorunlu alanlar müşteri adı, vade ve kalan tutar. Kalan yoksa fatura tutarından ödenen çıkarılır.
- Aynı fatura no farklı vadeyle gelirse taksit sayılır; birebir aynı satır tekrar sayılır ve kullanıcıya gösterilir.
- Yeni listede azalan kalan, o gün yapılmış ödeme olarak yazılır. Listede olmayan fatura cevap gelene kadar açık kalır.
- Listedeki telefon ya da e-posta kayıtlı olandan farklıysa kayıtlı olan korunur ve bildirilir.

## Aşama 2 sonucu
Bugün, Müşteri, Liste yükle ve Ayarlar ekranları ile mesaj hazırlama tamam. 6–10 ve 13 numaralı sorunlar giderildi.
- Mesajı uygulama göndermez; metni wa.me, e-posta ya da kopyalama ile dışarı verir. Kullanıcı "Evet, gönderdim" demeden kayda geçmez.
- Tehdit ve tanıtım ifadesi olan metin dışarı açılmaz. Sıklık, mesai saati ve bekleyen söz yalnız uyarır.
- Sabit hatta WhatsApp düğmesi kapalıdır; cep numarası istenir.
- Yedek tek JSON dosyasıdır, geri yüklemeden önce bütün içeriği denetlenir.

## Aşama 3 sonucu
Cevap işaretleme tamam. 11 ve 12 numaralı sorunlar giderildi.
- Cevap kelimelere bakılarak okunur: ödeme sözü, kısmi ödeme, itiraz, "ödedim" ya da belirsiz. Kullanıcı onaylamadan kayıt yapılmaz, son kayıt geri alınabilir.
- Türkçe harfsiz ve gündelik yazım okunur. Olumsuz cümledeki gün söz sayılmaz.
- Aynı cevapta iki ayrı söz varsa yalnız ilki kaydedilir ve bu ekranda söylenir.
- Söz günü bitene kadar müşteri listeye girmez, ödeme görünmezse ertesi gün en üste çıkar. İtiraz, çözüldü denene kadar hatırlatmayı durdurur.
- Bekletilen müşteriler Bugün ekranının altında sebebiyle görünür.

## Aşama 4 sonucu
- Güvenlik politikası `index.html` içinde: sayfa yalnız kendi dosyalarını yükler, hiçbir adrese bağlanamaz. `netlify.toml` aynı kuralı sunucu başlığı olarak da verir.
- `scripts/guven-testi.mjs` 12 ayrı yolla dışarı istek dener. Kural kaldırılınca 12'si de ulaşır, kural varken hiçbiri ulaşmaz.
- Politika, kullanıcının kendi açtığı WhatsApp ve e-posta bağlantısını kapatmaz; oradaki metin o uygulamaya geçer.
- Yedek ilk listeden sonra ve 7 günde bir hatırlatılır. Kullanıcı "indi" demeden alınmış sayılmaz.
- Yedek ayrı bir tarayıcı profilinde geri yüklenerek denendi, veri birebir aynı çıktı.
- İki sekme açıkken eski sekmenin yeni kaydın üstüne yazması engellendi.
- Harici yapay zekâ çağrısı ve anahtar ekranı zaten taşınmamıştı; kaynakta olmadığını test denetler.

## Aşama 5 sonucu
Açılış sayfası hazır: ne yaptığı, örnekle deneme, kendi listesini yükleme, verinin yeri, neyi yapmadığı. Uydurma sayı, yorum ya da kullanıcı iddiası yok.
- Sorunlu deneme dosyaları yalnız örnek açıkken görünür ve gerçek listeyle karışmaz.
- Yayın adımları `docs/yayin.md` içinde. Yayını hesap sahibi yapar.
