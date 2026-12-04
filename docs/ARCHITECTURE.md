# Mimari

## Amaç ve ilke

Bu proje, tüm dosya formatlarını açabilen bir Electron + TypeScript + React
masaüstü uygulamasıdır. Temel ilke: her dosya mutlaka açılır; tanınmayan
formatlar HexViewer ile gösterilir.

## Teknoloji

- Electron
- TypeScript
- React
- electron-vite

## Dosya açma akışı

1. Dosya seçilir ve dosya bilgileri alınır.
2. Format tespiti sırasıyla magic bytes, uzantı ve içerik analiziyle yapılır.
3. `canHandle(file)` sonucu en yüksek olan viewer seçilir.
4. Uygun viewer yoksa FFmpeg, LibreOffice gibi bir dönüştürücü denenir.
5. Dönüştürücü de yoksa dosya HexViewer ile, metadata ve metin dizeleriyle
   gösterilir.

## Klasör yapısı

- `src/main`: Ana süreç, dosya okuma ve yan araçlar.
- `src/preload`: Renderer ile ana süreç arasındaki IPC köprüsü.
- `src/renderer/src`: React arayüzü.
- `src/renderer/src/viewers`: Her dosya formatı için ayrı viewer dosyaları.
- `src/shared`: Süreçler arasında kullanılan ortak tipler.

## Viewer eklentileri

Her viewer, `FileInfo` alan `canHandle(file)` metoduyla 0-100 arasında güven
skoru döndürür ve `render` metoduyla dosya içeriğini gösterir. Magic bytes
eşleşmeleri 90 ve üzeri, uzantı eşleşmeleri yaklaşık 60, HexViewer fallback'i 1
skor alır. Registry kullanılabilir viewer'lar arasından en yüksek skoru seçer.

Her viewer kendi dosyasındadır ve `registry.ts` içinde tek bir
`registerViewer(viewer)` çağrısıyla kaydedilir. Registry, yeni viewer eklemek için
değiştirilmesi gereken çekirdek bir seçim algoritması içermez; seçim testi yeni
bir viewer'ın ayrı registry'ye kaydedilebildiğini doğrular.

TextViewer Monaco Editor'ı yerel paketlerden ve Vite tarafından paketlenen
worker'lardan kullanır; ağ/CDN gerektirmez. Dosya okuma ve karakter kodlaması
tespiti ana süreçtedir, içerik renderer'a preload IPC üzerinden aktarılır.
ImageViewer görselleri güvenli `img` kaynağı olarak gösterir.

## Kararlar

- Sıfırdan parser yazmak yerine hazır kütüphaneler ve araçlar kullanılır.
- Yan araçlar: FFmpeg, ImageMagick, LibreOffice, 7-Zip ve ExifTool.
- Yeni bir format desteği, `src/renderer/src/viewers/` altında yeni bir viewer
  dosyası eklenerek sağlanır; çekirdek kodun değiştirilmesi hedeflenmez.
