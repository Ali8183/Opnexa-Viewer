# Katkı Rehberi (`CONTRIBUTING.md`)

Opnexa Viewer projesine katkı vermeden önce [`AGENTS.md`](AGENTS.md) ve [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) belgelerini inceleyin.

## Temel Kurallar

- **Modüler Viewer Eklentileri**: Her format ailesi için `src/renderer/src/viewers/` altında ayrı bir eklenti dosyası oluşturun ve `src/renderer/src/viewers/registry.ts` üzerinden kaydedin. Çekirdek uygulama kabuğunu değiştirmeden yeni format ekleyin.
- **Güvenli I/O**: Dosyalar yalnızca ana süreçte (`src/main/`) okunur; renderer ile yalnızca `src/preload/index.ts` üzerindeki `contextBridge` IPC'si üzerinden veri paylaşılır. Uzak URL yükleme veya dosya çalıştırma yapmayın.
- **Test Fikstürleri**: Repoya yalnızca lisansı açık, yeniden dağıtıma uygun ve kişisel veri içermeyen küçük (< 1 MiB) test dosyaları ekleyin; her yeni fikstürün kaynağını ve lisansını `test-fixtures/README.md` içinde belgeleyin.
- **Doğrulama**: Değişiklik göndermeden önce aşağıdaki kontrollerin tamamını geçin:

```bash
npm run typecheck
npm run lint
npm test
npm run test:e2e
```
