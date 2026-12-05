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
Chromium'un açamadığı görseller için ImageMagick 7.1.2-36'nın Windows x64
portable Q16-HDRI build'i SHA-256 doğrulamalı `npm run fetch-tools` komutuyla
`resources/bin/imagemagick/` altına hazırlanır. Hazır binary ve yardımcı
dosyalar yaklaşık 250.63 MiB yer kaplar; git'e eklenmez, Windows x64 dağıtımına
`resources/` altından alınır. `resources/imagemagick-policy/policy.xml` MVG,
MSL, URL/HTTPS, EPHEMERAL, TEXT, LABEL ve `@` dosya okumayı engeller; bellek,
disk, süre ve thread sınırları da dönüştürme komutuna uygulanır. EPS/AI için
Ghostscript paketlenmediğinden bunlara önizleme sağlanmaz.

### Office önizleme ve isteğe bağlı bileşenler

Office viewer (`src/renderer/src/viewers/officeViewerPlugin.ts`) registry'ye
tek plugin olarak eklenir. DOCX, XLS/XLSX/XLSM/ODS/CSV/TSV ve PPTX'in hafif
ayrıştırması ana süreçte yapılır; renderer yalnızca sınırlı Office modeli veya
PDF baytlarını IPC üzerinden alır. DOCX HTML'i renderer'da DOMPurify ile
temizlenir ve `sandbox` izni olmayan iframe içinde, `default-src 'none'`
Content-Security-Policy ile gösterilir; bağlantı ve uzak görsel kaynakları
çıkarılır.

Tablo dosyaları, eski ve güvenlik sorunu bulunan npm `xlsx` paketi yerine
SheetJS'in resmi `xlsx-0.20.3.tgz` dağıtımından ayrıştırılır. SheetJS XLS, XLSX,
XLSM, ODS, CSV ve TSV'yi tek bir parser ile kapsadığı için yalnız XLSX/CSV
odaklı ExcelJS yerine seçilmiştir. Yalnız hücre değerleri renderer'a aktarılır;
formüller çalıştırılmaz. Görünüm en fazla 100.000 satır ve 1.000.000 hücreyi
alır, büyük listelerde satırları sanallaştırır ve kesilmeyi bildirir. PPTX'ten
slayt metinleri ve konuşmacı notları çıkarılır; tam görsel düzen için
LibreOffice kullanılabilir.

OOXML/ODS arşivleri çıkartılmadan `yauzl` ile denetlenir: en fazla 10.000 girdi,
100 MiB toplam açılmış veri ve 1.000:1 sıkıştırma oranı. XML içindeki DTD ve
entity bildirimleri parser'lardan önce reddedilir. Office XML'i ağdan veya
dosya sisteminden harici entity çözümlemez.

`src/main/components/registry.ts` ve `manager.ts`, isteğe bağlı bileşenleri
tanımlar ve indirir. LibreOffice yalnız kullanıcı onayıyla indirilir;
HTTPS, sabit resmi alan adı allowlist'i, yönlendirme denetimi ve beklenen
boyut/SHA-256 doğrulaması zorunludur. Yarım kalan indirme ve checksum hatası
temizlenir; geçerli MSI `app.getPath('userData')/components/` altında staging
klasörüne indirilir ve `msiexec /a /qn TARGETDIR=...` ile aynı kullanıcı
alanına çıkarılır. Sistem geneline kurulum yapılmaz. Sabit LibreOffice
26.2.7 Windows x64 MSI'sı 373.121.024 bayt (yaklaşık 356 MiB), SHA-256
`480fecf759fc6393bd614fbf43753eb95a8198fc1a065d41b727e3b664cd1e59` değerindedir.
URL ve checksum, Document Foundation'ın resmi [Windows x64 MSI dizininden](https://download.documentfoundation.org/libreoffice/stable/26.2.7/win/x86_64/)
ve bu MSI için sağladığı [mirrorlist metadata kaynağından](https://download.documentfoundation.org/libreoffice/stable/26.2.7/win/x86_64/LibreOffice_26.2.7_Win_x86-64.msi.mirrorlist)
doğrulanmıştır. Resmi indirme uç noktası metalink aynalarına yönlendirebildiğinden yalnızca
registry'de sabit listelenen resmi ayna alan adları kabul edilir.

Kurulu LibreOffice Office dosyalarını ayrı geçici kullanıcı profiliyle,
makro güvenlik seviyesi en yüksek olacak şekilde ve `execFile` argüman dizisi
üzerinden PDF'e çevirir; sonuç mevcut 500 MiB dönüşüm cache'ine alınır ve
PdfViewer ile gösterilir. İndirme ve dönüştürme IPC ilerleme/iptal destekler.
Kurulu değilse DOCX/tablo/PPTX hafif viewer'ı kullanılır; hafif desteği olmayan
belgelerde kullanıcıya LibreOffice indirme veya HexViewer seçeneği sunulur.
Renderer ham dosya sistemi veya indirilen dosyanın yolunu alamaz.

Kaynak paketleme girdilerindeki sidecar ağaçlarının toplamı (FFmpeg, FFprobe,
ExifTool, 7-Zip ve ImageMagick kaynakları; npm paketlerindeki platform
varyantları dahil) **744.300.934 bayt / 709,82 MiB** olarak ölçülmüştür.
Windows x64 için `electron-builder --dir` çıktısındaki gerçek sidecar hedefleri
**744.220.417 bayt / 709,74 MiB** yer kaplar; bunun **262.807.458 baytı /
250,63 MiB** ImageMagick'tir. İsteğe bağlı bileşene dönüştürülmesi bu miktarda
paket payload'ı tasarrufu sağlar; yan araç payload'ı **481.412.959 bayt /
459,11 MiB** olurdu. Aynı unpacked uygulama ölçümünde Electron, uygulama ve
sidecar'ların toplamı **1.358.868.954 bayt / 1.295,92 MiB**'dir; ImageMagick
çıkarılırsa teorik toplam **1.096.061.496 bayt / 1.045,29 MiB** olur. Bu görev
ImageMagick'i isteğe bağlı bileşene dönüştürmez.

Gerçek Windows x64 unpacked çıktısındaki araç bazlı sidecar ölçümleri:

| Araç        |            Bayt |        MiB |
| ----------- | --------------: | ---------: |
| FFmpeg      |      82.916.773 |      79,08 |
| FFprobe     |     351.498.224 |     335,21 |
| ExifTool    |      34.694.444 |      33,09 |
| 7-Zip       |      12.303.518 |      11,73 |
| ImageMagick |     262.807.458 |     250,63 |
| **Toplam**  | **744.220.417** | **709,74** |

Gerçek LibreOffice MSI indirme ve DOCX→PDF E2E denemesi başlatılmış, ancak
resmi indirme bağlantısı TLS aktarımı sırasında `ECONNRESET` ile bağlantıyı
kapatmıştır. Bu nedenle bu ortamda LibreOffice'in gerçek kurulumu ve dönüşümü
doğrulanamamıştır; indirme denemesi `RUN_REAL_LO_E2E=1` ile ayrıca
çalıştırılabilir.

RAW dosyalarında önce ExifTool ile `PreviewImage`, `JpgFromRaw` veya
`ThumbnailImage` JPEG'i çıkarılır. Bu bulunmazsa ImageMagick denenir; ikisi de
başarısızsa uygulama açık hata gösterir ve HexViewer/metadata kullanılabilir.
Bilgi çubuğu önizlemenin gömülü JPEG'den geldiğini belirtir.

FontViewer TTF, OTF, WOFF, WOFF2 ve TTC dosyalarını opentype.js/fontkit ile
inceler; örnek yazıyı bellekteki `FontFace` ile gösterir, sistemi değiştirmez.
EbookViewer EPUB, MOBI, AZW3 ve FB2 metinlerini bölüm bölüm açar; CBZ/CBR
sayfalarını mevcut arşiv altyapısından çıkarma yapmadan okur. EPUB içeriği
izinli etiketlerle yeniden kurulur, sandbox'lı iframe içinde ve ağ erişimi
kapalı olarak gösterilir.

3D ModelViewer, Three.js'in resmi loader'larıyla glTF/GLB, OBJ/MTL, STL, PLY,
FBX, Collada, 3MF ve 3DS dosyalarını açar. Model dosyalarının harici kaynakları
yalnızca aynı klasörden, ana süreçte doğrulanan dosya izinleriyle okunur;
yükleyiciler ağ URL'lerini reddeder. Büyük dosyalarda yükleme bilgisi gösterilir,
WebGL kullanılamazsa Hex fallback sunulur.

DatabaseViewer SQLite dosyalarını `node:sqlite` ile salt okunur, kullanıcı
sorgusu çalıştırmadan açar; sonuçlar sayfa sayfa IPC üzerinden aktarılır.
Parquet şeması ve ilk satırları saf JavaScript `hyparquet` ile okunur.
GISViewer GeoJSON, TopoJSON, KML/KMZ, GPX ve Shapefile verisini vektör olarak
yerel koordinat düzleminde çizer; çevrimiçi harita tile'ı veya ağ isteği
kullanmaz. GIS girdilerinde boyut, özellik ve koordinat sayısı sınırları
uygulanır; XML DTD ve harici entity'ler reddedilir. GeoJSON `FeatureCollection`
içeren `.json` dosyası TextViewer'a geçiş seçeneği korunarak GISViewer'a
yönlendirilir.

ImageMagick'in bu portable build'inde AVIF, BMP varyantları, DNG, EXR, HEIC,
HEIF, JPEG XL, PCX, PSD, TGA, TIFF, WebP ve XCF decoder'ları doğrulanmıştır.
Format desteği dosyanın codec/delegate gereksinimlerine bağlıdır; tekil dosya
okunamazsa uygulama bunu hata olarak bildirir. Binary lisans ayrıntıları için
[THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md) belgesine bakın.

Metadata, kullanıcı “Dosya Hakkında” panelini açtığında ExifTool ile ana
süreçte okunur; arama/gruplama yereldir ve metadata hiçbir ağ isteğine
gönderilmez.

## Kararlar

- Sıfırdan parser yazmak yerine hazır kütüphaneler ve araçlar kullanılır.
- Yan araçlar: FFmpeg, ImageMagick, LibreOffice, 7-Zip ve ExifTool.
- Büyük bileşenler uygulama paketine gömülmez; LibreOffice açık kullanıcı
  onayıyla, checksum doğrulanarak `userData/components` altına çıkarılır.
- Office tablolarında SheetJS'in resmi 0.20.3 dağıtımı kullanılır; eski npm
  `xlsx` sürümü kullanılmaz.
- ImageMagick portable binary'si yalnızca Windows x64 için resmi upstream
  arşivinden indirilir; SHA-256 doğrulanır ve güvenli policy ile çalıştırılır.
- Yeni bir format desteği, `src/renderer/src/viewers/` altında yeni bir viewer
  dosyası eklenerek sağlanır; çekirdek kodun değiştirilmesi hedeflenmez.
