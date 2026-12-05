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

PDF.js worker'ı da Vite ile yerel asset olarak paketlenir. PDF sayfaları yalnızca
seçili sayfa istendiğinde çizilir. Arşiv listelemede ZIP merkezi dizinini dosya
çıkarmadan okumak için `yauzl`, TAR/TAR.GZ akışlarını çıkarmadan taramak için
`tar-stream` kullanılır. RAR ve 7z listeleri `7zip-bin` içindeki 7-Zip'in liste
komutuyla alınır; bu yaklaşım sıkıştırılmış girdileri belleğe açmaz ve nadir
formatlar için yeni parser yazmayı önler. Liste en fazla 10.000 girdide kesilir.

Ses/video dosyaları renderer'a kopyalanmaz. Ana süreç kullanıcı tarafından
seçilmiş dosyalar için rastgele token üretir ve `app-file://<token>/media`
üzerinden byte-range destekli akış sunar. Protokol URL'si dosya yolu içermez ve
yalnızca seçilmiş dosyalara karşılık gelen token'ları kabul eder; yeni dosya
erişim IPC'leri seçilen dosya izin listesini ve boyut sınırlarını doğrular.
Playwright Electron E2E testleri geçici test dosyaları oluşturur, dialog yerine
dosya-bazlı drag/drop olayları kullanır ve ekran görüntülerini
`e2e-screenshots/` altında saklar.

## Yan araçlar ve dönüştürme

`src/main/tools/registry.ts`, FFmpeg, FFprobe, ExifTool ve 7-Zip araçlarını
kaydeder; geliştirmede npm paketlerinden, paketlenmiş uygulamada
`resources/` altındaki `asarUnpack` dosyalarından yollarını çözer. Araç
durumu/sürümü ayrıca sorgulanabilir. `src/main/tools/run.ts` araçları
`execFile` ile, shell kullanmadan ve argüman dizisi olarak çalıştırır; varsayılan
zaman aşımı, çıktı sınırı ve `AbortSignal` iptali uygular.

Dönüştürme çıktıları işletim sisteminin geçici dizinindeki
`EveryFileTypeOpen/conversion-cache` altında tutulur. Cache anahtarı canonical
dosya yolu, değiştirilme zamanı, boyut ve hedef formata dayanır; toplamı 500
MB'ı aşınca eski girdiler temizlenir ve uygulama kapanırken cache temizlenir.
İlerleme yüzdesi ve iptal IPC üzerinden iletilir. FFmpeg video çıktısını
H.264/AAC MP4, ses çıktısını MP3, desteklenen özel görselleri PNG yapar;
FFprobe süre, akış, codec, çözünürlük ve bitrate bilgisini sağlar.

FFmpeg'in kullanılabilir formatları dağıtılan binary yapılandırmasına bağlıdır.
Bu projede doğrulanan Windows binary'sinde TIFF, PSD ve OpenEXR decoder'ları
bulunur; HEIC/HEIF, JPEG XL, TGA ve kamera RAW/DNG decoder'ları bulunmaz.
Desteklenmeyen görsel formatları açıkça hata verir; sonraki genişletme
ImageMagick/RAW araç entegrasyonudur. Binary lisans ayrıntıları için
[THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md) belgesine bakın.

Metadata, kullanıcı “Dosya Hakkında” panelini açtığında ExifTool ile ana
süreçte okunur; arama/gruplama yereldir ve metadata hiçbir ağ isteğine
gönderilmez.

## Kararlar

- Sıfırdan parser yazmak yerine hazır kütüphaneler ve araçlar kullanılır.
- Yan araçlar: FFmpeg, ImageMagick, LibreOffice, 7-Zip ve ExifTool.
- Yeni bir format desteği, `src/renderer/src/viewers/` altında yeni bir viewer
  dosyası eklenerek sağlanır; çekirdek kodun değiştirilmesi hedeflenmez.
