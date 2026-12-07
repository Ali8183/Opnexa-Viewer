# Ajan Talimatları

Başlamadan önce `docs/ARCHITECTURE.md` ve `TASKS.md` dosyalarını oku. Her görev
sonunda `TASKS.md` dosyasını güncelle. Birim testlerini ve E2E testlerini sen
çalıştır; elle test isteme.

Her görev sonunda commit oluştur ve bir seferde yalnızca tek küçük görev yap.
Değişiklikleri tamamladıktan sonra çalıştığını doğrula.

## Proje komutları

- `npm run typecheck`
- `npm run lint`
- `npm test`
- `npm run test:e2e`
- `npm run build`

## Proje kuralları

- Her format için `src/renderer/src/viewers/` altında ayrı bir viewer dosyası
  oluştur.
- Çekirdek kodu değiştirmeden yeni viewer eklenebilmesini sağla.
- Dosyaları yalnızca ana süreçte oku; renderer'a içeriği IPC ile aktar.
- Açıklamaları Türkçe, kodu ve değişken adlarını İngilizce yaz.
- Commit iletilerine `Co-authored-by` satırı ekleme.
