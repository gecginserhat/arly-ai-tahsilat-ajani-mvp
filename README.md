# Arly Pilot

Vadeli satış yapan işletmeler için: açık fatura listesini yükle, bugün kimi neden arayacağını gör.
Bu dal `main`'e birleştirilmez. Plan ve kararlar: `docs/pilot-plan.md`.

- `src/engine`: hesaplama kuralları (dosya okuma, liste, söz, cevap, mesaj)
- `src/pilot`: dosya açma, listeleri birleştirme, cihazda saklama (`arly-pilot` anahtarı)
- `src/ui`: ekranlar
- `src/samples`: uydurma bozuk örnek dosyalar (`node scripts/ornek-uret.mjs` üretir)

```
npm ci
npm test
npm run build
node scripts/guven-testi.mjs   # Playwright kuruluysa: dışarı bağlantı ve yedek denemesi
```

Gerçek bir işletmenin dosyası bu depoya konmaz.
