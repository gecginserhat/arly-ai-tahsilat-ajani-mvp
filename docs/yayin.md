# Arly Pilot'u Netlify'da yayınlama (telefondan)

Düğme adları Netlify'da değişebilir; en önemli adım 5'tir.

1. Telefonun tarayıcısında `app.netlify.com` adresini açın, GitHub ile kaydolun, ücretsiz planı seçin.
2. "Add new project" → "Import an existing project" → "GitHub".
3. GitHub izin isterse "Only select repositories" deyip yalnız `arly-ai-tahsilat-ajani-mvp` deposunu seçin.
4. Listeden bu depoya dokunun.
5. "Branch to deploy" alanında `main` yazar. Bunu `pilot` yapın. `main` kalırsa eski demo yayınlanır.
6. Derleme komutu (`npm run build`) ve klasör (`dist`) `netlify.toml` dosyasından gelir, değiştirmeyin.
7. Deploy düğmesine basın. Bitince verilen `….netlify.app` adresini açın.
8. İlk satır "Bugün kimi, neden arayacağınızı görün" olmalı. Eski demo açılırsa 5. adıma dönün.

- Yayından sonra `pilot` dalına giden her değişiklik siteyi günceller. Ücretsiz planda aylık 300 kredi vardır, her yayın 15 kredidir; kredi biterse site ay sonuna kadar durur.
- Sayfa arama motorlarına kapalıdır (`noindex`). Bağlantıyı bilen herkes açabilir, ama kimse başkasının listesini göremez.
- Vercel'deki canlı demo ve `main` dalı bundan etkilenmez.
