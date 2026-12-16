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
Chromium'un açamadığı özel görseller için ImageMagick 7.1.2-36 (`Windows x64
portable Q16-HDRI`) artık uygulama kurulumuyla paketlenmez; isteğe bağlı
bileşen (`src/main/components/registry.ts`) olarak resmi GitHub Releases `.7z`
arşivinden (`ImageMagick-7.1.2-36-portable-Q16-HDRI-x64.7z`, **12.205.968 bayt**,
SHA-256 `e7c705840e2d989eb9fdbd5c2ac87c5b7a9f95b97daee1a1e6e66aa152548ae5`)
kullanıcı onayıyla indirilir. Portable ZIP (~38 MiB) veya EXE yükleyici yerine
`.7z` arşivi seçilmiştir; çünkü uygulama paketinde halihazırda bulunan `7zip-bin`
(`7za.exe`, 1,18 MiB) aracılığıyla sistem genelinde kurulum gerektirmeden ve en
düşük indirme boyutuyla (~11,64 MiB) doğrudan `userData/components/imagemagick/`
altına açılır (`resources/imagemagick-policy/policy.xml` ise pakette kalır).
Geliştirme ortamında yerel testler için `npm run fetch-tools` çıktısı
`resources/bin/imagemagick/` altında tutulabilir, ancak paketli dağıtımda yalnız
`components/` üzerinden çözülür.

ImageMagick kurulu değilken bile yerel PNG/JPG/GIF/WebP/BMP/ICO/SVG/AVIF
yolları Chromium ile, `tif`/`tiff`/`psd` (ilk sayfa/katman) FFmpeg dönüşümüyle
ve kamera RAW önizlemeleri ExifTool gömülü JPEG çıkarımıyla çalışmaya devam
eder. ImageMagick çalıştırıldığında `MAGICK_CONFIGURE_PATH` sıralamasıyla önce
`resources/imagemagick-policy/policy.xml` uygulanır; MVG, MSL, URL/HTTPS,
EPHEMERAL, TEXT, LABEL, `@` dosya okuma ve delegeler engellenir; `-limit`
bellek/disk/süre/thread sınırları aynen geçerlidir. EPS/AI için Ghostscript
paketlenmediğinden önizleme sağlanmaz.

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
26.2.7.3 Windows x64 MSI'sı 373.121.024 bayt (yaklaşık 356 MiB), SHA-256
`480fecf759fc6393bd614fbf43753eb95a8198fc1a065d41b727e3b664cd1e59` değerindedir.
URL, kalıcı sürüm arşivi `https://downloadarchive.documentfoundation.org/libreoffice/old/26.2.7.3/win/x86_64/LibreOffice_26.2.7.3_Win_x86-64.msi` adresine sabitlenmiştir; `.msi.sha256` dosyası ve `Content-Length` başlığı doğrudan resmi arşiv sunucusundan doğrulanmıştır. Resmi indirme uç noktası metalink aynalarına yönlendirebildiğinden yalnızca
registry'de sabit listelenen resmi ayna alan adları kabul edilir.

Kurulu LibreOffice Office dosyalarını ayrı geçici kullanıcı profiliyle,
makro güvenlik seviyesi en yüksek olacak şekilde ve `execFile` argüman dizisi
üzerinden PDF'e çevirir; sonuç mevcut 500 MiB dönüşüm cache'ine alınır ve
PdfViewer ile gösterilir. İndirme ve dönüştürme IPC ilerleme/iptal destekler.
Kurulu değilse DOCX/tablo/PPTX hafif viewer'ı kullanılır; hafif desteği olmayan
belgelerde kullanıcıya LibreOffice indirme veya HexViewer seçeneği sunulur.
Renderer ham dosya sistemi veya indirilen dosyanın yolunu alamaz.

`electron-builder.yml` içindeki `win.files` kuralları `ffprobe-static` (`darwin`, `linux`, `win32/ia32`), `7zip-bin` (`linux`, `mac`, `win/arm64`, `win/ia32`) ve `exiftool-vendored.pl` platform ikililerini Windows x64 paketinden hariç tutar; yalnızca geçerli platformun (`win32/x64`) ikilileri paketlenir. `ffmpeg-static` zaten yalnızca Windows x64 `ffmpeg.exe` içerir, `exiftool-vendored.exe` ise yalnızca Windows ikilisini taşır.

Windows x64 için `electron-builder --dir` çıktısındaki yan araç boyutları önce ve sonra:

- **Önceki yan araç toplamı**: **744.220.417 bayt / 709,74 MiB** (ImageMagick olmadan 481.412.959 bayt / 459,11 MiB; toplam unpacked uygulama 1.358.868.954 bayt / 1.295,92 MiB).
- **Sonraki yan araç toplamı**: **444.714.069 bayt / 424,11 MiB** (**299.506.348 bayt / 285,63 MiB** azalma; ImageMagick hariç 181.906.611 bayt / 173,48 MiB). Sonraki toplam unpacked uygulama (Three.js/GIS/çalıştırılabilir ayrıştırıcı bağımlılıkları dahil) **1.467.053.182 bayt / 1.399,09 MiB**'dir.

Gerçek Windows x64 unpacked çıktısındaki araç bazlı sidecar ölçümleri (önce → sonra):

| Araç        |     Önce (Bayt) | Önce (MiB) |    Sonra (Bayt) | Sonra (MiB) |
| ----------- | --------------: | ---------: | --------------: | ----------: |
| FFmpeg      |      82.916.773 |      79,08 |      82.916.773 |       79,08 |
| FFprobe     |     351.498.224 |     335,21 |      63.061.968 |       60,14 |
| ExifTool    |      34.694.444 |      33,09 |      34.694.444 |       33,09 |
| 7-Zip       |      12.303.518 |      11,73 |       1.233.426 |        1,18 |
| ImageMagick |     262.807.458 |     250,63 |     262.807.458 |      250,63 |
| **Toplam**  | **744.220.417** | **709,74** | **444.714.069** |  **424,11** |

Gerçek LibreOffice MSI indirme ve DOCX→PDF E2E denemesi başlatılmış, ancak
resmi indirme bağlantısı TLS aktarımı sırasında `ECONNRESET` ile bağlantıyı
kapatmıştır. Bu nedenle bu ortamda LibreOffice'in gerçek kurulumu ve dönüşümü
doğrulanamamıştır; indirme denemesi `RUN_REAL_LO_E2E=1` ile ayrıca
çalıştırılabilir.

### Boyut analizi

Paketleme küçültmesi öncesinde Windows x64 `dist/win-unpacked` çıktısı **1.467.053.182 bayt (1.399,09 MiB / ~1,47 GB)** boyutundaydı. Bu boyutun başlıca kaynakları:

- **`resources/app.asar` (569,12 MiB / 5.961 dosya)**: Önceki `dist/` çıktısının paket içine sızması (**368,85 MiB**), `electron-vite` tarafından `out/renderer/` içine zaten paketlenen renderer bağımlılıklarının `node_modules/` altında tekrar kopyalanması (**163,15 MiB**; `monaco-editor` 77,09 MiB, `pdfjs-dist` 35,46 MiB, `three` 11,15 MiB, `xlsx` 7,66 MiB, `opentype.js` 3,44 MiB, `dompurify` 1,50 MiB ve çeşitli `*.map` dosyaları 29,41 MiB), `out/` (**29,74 MiB**), `e2e-screenshots/` (**2,80 MiB**) ve `.git/` (**2,14 MiB**).
- **`resources/bin/imagemagick/` (250,63 MiB)**: 8 adet statik bağlı 31,13 MiB'lık EXE (`magick.exe`, `identify.exe`, `compare.exe`, `composite.exe`, `conjure.exe`, `mogrify.exe`, `montage.exe`, `stream.exe`).
- **Electron/Chromium çekirdeği (~321,31 MiB)**: `files.exe` (236,32 MiB), `dxcompiler.dll` (24,56 MiB), `LICENSES.chromium.html` (19,53 MiB), `resources.pak` (11,86 MiB), `icudtl.dat` (10,32 MiB), `vk_swiftshader.dll` (5,26 MiB), `d3dcompiler_47.dll` (4,52 MiB), `ffmpeg.dll` (2,97 MiB), `dxil.dll` (1,44 MiB), `chrome_200_percent.pak` (1,21 MiB) vb.
- **`resources/app.asar.unpacked/` (210,41 MiB)**: `ffmpeg-static` (79,08 MiB), `ffprobe-static` (60,14 MiB), ana süreçte kullanılmayan `@napi-rs/canvas-win32-x64-msvc` (`skia.win32-x64-msvc.node` 26,43 MiB + `icudtl.dat` 10,37 MiB = 36,89 MiB), `exiftool-vendored.exe` (33,09 MiB) ve `7zip-bin` (1,18 MiB).
- **`locales/` (48,30 MiB)**: Tüm Chromium dil paketleri (yalnızca `tr` ve `en-US` dışındakiler).

Ölçülen ilk 40 en büyük dosya (`dist/win-unpacked` küçültme öncesi baz ölçüm):

| Sıra | Boyut (MiB) | Dosya / Yol |
| ---: | ----------: | --- |
| 1 | 569,12 | `resources/app.asar` |
| 2 | 236,32 | `files.exe` |
| 3 | 78,96 | `resources/app.asar.unpacked/node_modules/ffmpeg-static/ffmpeg.exe` |
| 4 | 60,14 | `resources/app.asar.unpacked/node_modules/ffprobe-static/bin/win32/x64/ffprobe.exe` |
| 5–12 | 8 × 31,13 | `resources/bin/imagemagick/{compare,composite,conjure,identify,magick,mogrify,montage,stream}.exe` |
| 13 | 26,43 | `resources/app.asar.unpacked/node_modules/@napi-rs/canvas-win32-x64-msvc/skia.win32-x64-msvc.node` |
| 14 | 24,56 | `dxcompiler.dll` |
| 15 | 19,53 | `LICENSES.chromium.html` |
| 16 | 11,86 | `resources.pak` |
| 17 | 10,37 | `resources/app.asar.unpacked/node_modules/@napi-rs/canvas-win32-x64-msvc/icudtl.dat` |
| 18 | 10,32 | `icudtl.dat` |
| 19 | 5,26 | `vk_swiftshader.dll` |
| 20 | 4,52 | `d3dcompiler_47.dll` |
| 21 | 3,26 | `resources/app.asar.unpacked/node_modules/exiftool-vendored.exe/bin/exiftool_files/perl532.dll` |
| 22 | 3,15 | `resources/app.asar.unpacked/node_modules/exiftool-vendored.exe/bin/exiftool_files/lib/Image/ExifTool/Geolocation.dat` |
| 23 | 2,97 | `ffmpeg.dll` |
| 24 | 2,27 | `resources/app.asar.unpacked/node_modules/exiftool-vendored.exe/bin/exiftool_files/lib/Image/ExifTool/TagNames.pod` |
| 25–30 | 1,69 – 1,44 | `locales/{ml,ta,kn,te,hi,bn}.pak` |
| 31 | 1,44 | `dxil.dll` |
| 32–33 | 1,43 – 1,40 | `locales/{gu,mr}.pak` |
| 34 | 1,36 | `resources/app.asar.unpacked/node_modules/exiftool-vendored.exe/bin/exiftool_files/libstdc++-6.dll` |
| 35–36 | 1,31 – 1,24 | `locales/{th,el}.pak` |
| 37 | 1,21 | `chrome_200_percent.pak` |
| 38 | 1,17 | `resources/app.asar.unpacked/node_modules/7zip-bin/win/x64/7za.exe` |
| 39–40 | 1,16 – 1,15 | `locales/{uk,ru}.pak` |

### Küçültme sonrası boyutlar, lazy loading ve araç değerlendirmesi

`electron-builder.yml` (`files` / `win.files`, `electronLanguages: ['tr', 'en-US']`, `compression: maximum`, NSIS `oneClick: false` + `allowToChangeInstallationDirectory: true` + `portable` hedefleri) ve renderer kod bölme (`React.lazy` + `Suspense`) sonrası ölçümler:

| Bileşen / Kalem | Önce (MiB / Bayt) | Sonra (MiB / Bayt) | Değişim |
| --- | ---: | ---: | ---: |
| `dist/win-unpacked` toplamı | 1.399,09 MiB (1.467.053.182 B) | **554,31 MiB** (581.238.370 B) | **−60,4%** |
| `resources/app.asar` | 569,12 MiB | **58,84 MiB** (61.693.871 B) | **−89,7%** |
| `resources/bin/imagemagick` | 250,63 MiB | **0 MiB** (isteğe bağlı 11,64 MiB `.7z`) | **−100%** |
| `resources/app.asar.unpacked` | 210,41 MiB | **173,51 MiB** (181.942.560 B) | **−17,5%** |
| `locales/` | 48,30 MiB | **1,22 MiB** (`tr.pak`, `en-US.pak`) | **−97,5%** |
| NSIS kurulum (`files-1.0.0-setup.exe`) | *üretilmedi* | **161,05 MiB** (168.878.192 B / 168,88 MB) | `< 300 MB` hedefi sağlandı |
| Portable (`files-1.0.0-portable.exe`) | *üretilmedi* | **143,76 MiB** (150.742.613 B / 150,74 MB) | — |

Renderer kod bölme (`TextViewer`/Monaco, `ModelViewer`/Three.js, `PdfViewer`/PDF.js dinamik `import()`):
- Ana giriş JS (`out/renderer/assets/index-*.js`): **12.232,84 kB** → **2.056,51 kB** (**−83,2%**); ayrılan chunk'lar: `TextViewer` 7.482,53 kB (+ CSS 255,16 kB), `ModelViewer` 1.902,52 kB, `PdfViewer` 796,56 kB.
- Uygulama başlangıç süresi (`.toolbar` görünür olana dek 3 çalıştırma ortalaması): **1.212 ms** → **731 ms** (**−39,7%**).

Büyük yan araçların paket içi tutma kararı:
- **`ffmpeg-static` (79,08 MiB)**: Ses/video dönüştürme ve ImageMagick yokken `tif`/`tiff`/`psd` PNG önizlemesi için zorunludur; kaldırılmadı.
- **`ffprobe-static` (60,14 MiB)**: `src/main/convert/ffprobe.ts` ve `media:probe`, akış türü, codec, çözünürlük, bitrate, örnekleme hızı ve kanal sayısını yapılandırılmış JSON olarak sağlar. `ffmpeg -i` stderr çıktısı kararsız metin ayrıştırması gerektirip alan/doğruluk kaybına yol açacağından işlev kaybı yaratmamak için **kaldırılmadı**; kullanıcı onayı olmadan çıkarılmayacaktır.
- **`exiftool-vendored.exe` (33,09 MiB)**: Kamera RAW gömülü JPEG önizlemeleri ve Dosya Hakkında metadata/DWG/XMP grupları için zorunludur; kaldırılmadı.

> [!WARNING]
> **Windows SmartScreen Uyarısı**: `files-1.0.0-setup.exe` ve `files-1.0.0-portable.exe` kod imzalama sertifikası olmadan üretildiğinden Windows kullanıcılarında SmartScreen uyarısı gösterebilir. Dağıtım öncesinde kurumsal/bireysel EV veya Trusted Signing sertifikası ile imzalanması önerilir.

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

### Çalıştırılabilir dosyalar, disk imajları ve evrensel dosya analizi

- **ExecutableViewer (`src/renderer/src/viewers/executableViewerPlugin.ts`)**: PE (`pe-library`), ELF (`elfy`) ve Mach-O/Universal (`macho`) için yerleşik npm kütüphaneleri kullanılmış; WebAssembly (LEB128 bölüm gezgini, `WebAssembly.Module` çalıştırmadan), Java `.class`, Android `.dex` ve `yauzl` üzerinden `.jar`/`.apk` konteynerleri ise sınırlı başlık okuyucularla desteklenmiştir. Sıfırdan tam PE/ELF/Mach-O parser yazmak yerine bu kütüphanelerin seçilmesi karmaşık relokasyon/bölüm/komut biçimlerinde bakım yükünü azaltır; ek olarak `macho` ve `elfy` çağrılarından önce bölüm/komut sayısı ve döngüsel offset sınırları ana süreçte doğrulanır. Dosya asla çalıştırılmaz; en fazla 32 MiB okuma, 256 bölüm, 1.000 içe/dışa aktarım ve 5 saniye ayrıştırma süresi sınırı uygulanır.
- **DiskImageViewer (`src/renderer/src/viewers/diskImageViewerPlugin.ts`)**: `iso`, `img`, `vhd`, `vhdx`, `vmdk`, `dmg`, `wim`, `squashfs`, `cab`, `msi`, `deb` ve `rpm` imajlarını önce mevcut 7-Zip sidecar altyapısıyla (`10.000` girdi sınırı) listeler. Listeleme başarısız olursa ana süreç ilk 128 KB'tan MBR/GPT bölüm tablosu ile ISO9660 (`CD001`), NTFS, FAT12/16/32, ext2/3/4, SquashFS, VHDX, VMDK, WIM, CAB, DEB ve RPM imzalarını çıkarır.
- **Evrensel Dosya Analizi (`HexViewer` / `HexAnalysisView.tsx`)**: Tüm viewer'lardan üst çubuktaki “Analiz (Hex olarak aç)” düğmesiyle erişilebilir ve `Hex | Strings | Entropi | Bilgi` sekmelerini sunar. Büyük dosyalarda tüm dosya belleğe alınmaz: Hex sekmesi `analysis:readChunk` ile 64 KB'lık pencereler okur, `Ctrl+G` offset atlama ve akışlı hex/metin arama destekler; Strings sekmesi ana süreçte parça parça tarama yaparak ASCII ve UTF-16LE dizeleri (`minLength` varsayılan 5, en fazla 50.000 sonuç) çıkarır; Entropi sekmesi blok bazlı Shannon entropisini SVG çizgi grafikte gösterir ve `>7.5` bölgeleri işaretler; Bilgi sekmesi magic bytes, tarihler ve akış halinde ilerleme bildirimli MD5/SHA-1/SHA-256 özetlerini sunar. Ayrıca herhangi bir viewer dosya ayrıştırmasında hata verirse `App.tsx` hatayı gösterir ve dosyayı otomatik olarak Analiz (HexViewer) görünümüne geçirir.

### CAD, bilimsel ve eski/nadir dosya formatları

- **Ortam sarmalayıcısı (`scripts/run-without-run-as-node.mjs`)**: Ana IDE oturumundan miras kalan `ELECTRON_RUN_AS_NODE=1` değişkeni Electron çalıştırılabilirinin Chromium parametrelerini reddetmesine yol açtığından `dev`, `start` ve `test:e2e` betikleri bu sarmalayıcı üzerinden çalıştırılarak değişken yalnızca alt süreç ortamında temizlenir; kalıcı kullanıcı/sistem ortam ayarları değiştirilmez.
- **CadViewer (`src/renderer/src/viewers/cadViewerPlugin.ts`)**:
  - **DXF**: `dxf-parser` (188 KiB, saf JS) ile renderer'da çizgi, polyline, daire, yay, metin ve katmanları çözer; 2B `<canvas>` üzerinde katman aç/kapat, yakınlaştırma/uzaklaştırma, sürükleyerek kaydırma, sığdırma ve sınır kutusu bilgisini sunar.
  - **DWG**: Doğrudan vektör çizimi yapmaz. Ana süreç (`src/main/cad.ts`) `AC10xx` sürüm kodunu AutoCAD sürümüne eşler, varsa gömülü küçük resmi (DWG sentinel veya ExifTool) ve ExifTool metadata gruplarını gösterir, tam görüntüleme için harici dönüştürücü/bileşen gerektiğini açıkça belirtir.
  - **STEP / IGES / BREP**: Ana süreçte (`src/main/cad.ts`) ilk 256 KB'tan `FILE_DESCRIPTION`, `FILE_NAME`, `FILE_SCHEMA`, IGES Start/Global veya `DBRep_DrawableShape` başlıklarını çıkarır; ek olarak `src/main/cadMesh.ts` üzerinden `occt-import-js` (LGPL-2.1, lazily loaded in main) ile B-Rep katıları üçgenleştirip `StepMeshPreview.tsx` (`Three.js` + `OrbitControls`, tel kafes ve kamera sıfırlama) ile 3B etkileşimli gösterir. Ana süreçte üçgenleştirme sayesinde renderer CSP'sine `'unsafe-eval'` eklenmeden (`script-src 'self' 'wasm-unsafe-eval'`) katı güvenlik korunur.
- **ScientificViewer (`src/renderer/src/viewers/scientificViewerPlugin.ts`)**:
  - **HDF5 & NetCDF (`.h5`, `.hdf5`, `.hdf`, `.nc`, `.cdf`)**: `h5wasm` (14,05 MiB, WASM bağımlılığı) yerine boyut ve başlangıç maliyetini düşük tutmak için aktif bakımlı ve WASM gerektirmeyen saf JavaScript **`jsfive`** (1,56 MiB, tek bağımlılık `pako`) ve **`netcdfjs`** (64 KiB, `iobuffer`) seçilmiştir. Grup/veri seti ağacı (500 düğüm sınırı), öznitelikler, şekil, veri tipi ve ilk 100 değer önizlenir; dosya boyutu sınırı 64 MiB'dir.
  - **FITS (`.fits`, `.fit`)**: 2880 baytlık HDU bloklarını ve başlık kartlarını ayrıştırır; ilk 2B görüntü HDU'sunu Min-Max veya ZScale (%2–%98) ölçeklemeyle `<canvas>`'a çizer.
  - **DICOM (`.dcm`)**: `dicom-parser` (534 KiB, bağımlılıksız) ile etiket tablosu ve sıkıştırılmamış piksel önizlemesi sunar. Hasta kimlik alanları (`PatientName`, `PatientID`, doğum tarihi, cinsiyet, adres) varsayılan olarak maskelenir, yerel “Göster” düğmesiyle açılır ve hiçbir ağ isteği yapılmaz.
  - **NumPy / Pickle / MATLAB**: `.npy`/`.npz` başlık/şekil/dtype ve ilk 100 değer okunur (`O` object dtype güvenlik nedeniyle reddedilir). `.pkl`/`.pickle` dosyaları rastgele kod çalıştırma riski nedeniyle **asla yüklenmez**, uyarı ve Hex/Analiz seçeneği gösterilir. `.mat` dosyalarında v7.3 (`jsfive` HDF5 yolu) ve v5 (`miMATRIX` / sınırlı `zlib` açma) değişkenleri listelenir.
- **Eski ve nadir format eklentileri (`src/main/legacyFormats.ts` + `src/renderer/src/viewers/*ViewerPlugin.ts`)**: `.torrent` (sınırlı bencode), `.ics`/`.vcf`, `.eml`/`.msg` (DOMPurify + `sandbox=""` + `default-src 'none'` CSP iframe), `.plist` (`bplist-parser` + XXE kapalı `fast-xml-parser`), `.reg`, `.lnk`, `.url`/`.desktop`, `.pem`/`.crt`/`.cer` (`node:crypto` `X509Certificate`, `.pem` içindeki `PRIVATE KEY` tamamen maskelenir), `.har`, `.jsonl`/`.ndjson`, `.srt`/`.vtt`/`.ass` ve `.m3u`/`.m3u8`/`.pls` ayrı küçük eklentiler olarak kaydedilmiştir; `DatabaseViewer` ayrıca `.db3`, `.s3db` ve `.sl3` uzantılarını da kapsar. Hiçbir eklenti dosyayı çalıştırmaz veya ağ isteği yapmaz.

### Sekmeler, klasör gezgini, ayarlar, tema ve dayanıklılık

- **Çoklu sekme ve bellek yönetimi (`src/renderer/src/tabs.ts`, `App.tsx`)**: Aynı dosya yolunda çift sekme açılmaz, var olan sekme öne getirilir. Arka plandaki 2 sekmeden eski veya 4 MiB'tan büyük sekme içerikleri serbest bırakılır ve tekrar seçildiğinde ana süreçten yeniden yüklenir; zoom ve kaydırma konumu sekme bazlı saklanır. E2E 30 dosya aç-kapat döngüsünde bellek artışı **RSS +11,1 MiB / V8 Heap +0,3 MiB** olarak ölçülmüştür.
- **Klasör gezgini (`src/main/folder.ts`, `FolderExplorer.tsx`)**: Yalnız yetkili kök klasör içinde `realpath` sınır denetimi, tek seviye lazy listeleme (`5.000` girdi sınırı), ata `realpath` kümesiyle symlink/junction döngü tespiti ve okuma izni hatası yakalama uygulanır.
- **Son açılanlar, ayarlar, CLI ve tek örnek kilidi (`src/main/store.ts`, `src/main/index.ts`)**: Ayarlar (`theme`: koyu/açık/sistem, `language`: `tr`/`en`, `defaultStringsMinLength`, `textFontSize`) ve son 20 açılan öğe `userData` içinde atomik JSON olarak saklanır; bozuk JSON varsayılanlara döner. `app.requestSingleInstanceLock()` ile çalışan pencere odaklanır ve CLI/`second-instance` dosya yolu yeni sekmede açılır; [`build/installer.nsh`](../build/installer.nsh) Windows “Birlikte Aç” HKCU kaydını yalnızca kurulumda kullanıcı kutucuğu işaretlerse ekler (varsayılan kapalı).
- **Güvenli dışa açma ve hata dayanıklılığı (`src/main/safeOpen.ts`, `src/main/logger.ts`, `ViewerErrorBoundary.tsx`)**: `shell.openPath` yalnızca dosya yetkili ise ve çalıştırılabilir/betik/kısayol uzantı ile magic-bytes engel listesini (`.exe`, `.bat`, `.ps1`, `.msi`, `.scr`, `.lnk`, `MZ`, `\x7fELF` vb.) geçerse çalışır. Renderer viewer hataları `ViewerErrorBoundary` ile yakalanıp sekmeyi güvenli `Analiz` (Hex) görünümüne geçirir; ana süreç `uncaughtException`/`unhandledRejection` olayları `userData/logs/` altında 5 dosyalı döngüyle dosya içeriği yazılmadan günlüğe kaydedilir.

### Ghostscript, hafif metin/kod biçimleri ve kapsam matrisi

- **Bileşen indirme dayanıklılığı ve gerçek ağ sınaması (`src/main/components/manager.ts`)**: Geçici ağ hatalarında (`ECONNRESET`, `ETIMEDOUT`, `EPIPE`, `EAI_AGAIN`, `ENOTFOUND`, `ECONNABORTED`, `ERR_STREAM_PREMATURE_CLOSE`) en fazla 3 yeniden deneme ve 30 sn soket etkinliği zaman aşımı uygulanır. Gerçek ağ doğrulamasında ImageMagick 7.1.2-36 GitHub arşivi (`12.205.968` bayt, SHA-256 doğrulamalı) başarıyla indirilip kurulmuş ve `.tga -> .png` dönüşümü yapılmıştır (portable derlemede HEIC *kodlama* delegate'i yer almaz). LibreOffice 26.2.7.3 için `downloadarchive.documentfoundation.org` (`HTTP 200`, `373.121.024` bayt, `.msi.sha256` uyumlu) bu ağda ~53,5 KB/s (~116 dk) ile sınırlandığı ve yansı `ftp.linux.org.tr` `ECONNRESET` verdiği için `RUN_REAL_LO_E2E=1` kurulum testi tamamlanamamıştır.
- **Ghostscript isteğe bağlı bileşeni (`src/main/ghostscript.ts`, `PostScriptViewer.tsx`)**: Resmî `ArtifexSoftware/ghostpdl-downloads` `gs10080` (`gs10080w64.exe`, `65.093.120` bayt, SHA-256 doğrulamalı, `AGPL-3.0-or-later` lisansı `docs/THIRD_PARTY_LICENSES.md` içinde belgeli) bileşeni kullanıcı onayıyla `userData/components/ghostscript` altına `7z` ile çıkarılır. Çalıştırmada `-dSAFER` bayrağı zorunludur ve `-dNOSAFER` girişleri ana süreçte reddedilir; `.eps`, `.ps` ve PDF olmayan `.ai` dosyaları PDF'e dönüştürülerek mevcut `PdfViewer` ile gösterilir.
- **E-kitap DRM koruması ve hafif biçim eklentileri**: `src/main/ebook.ts` PDB kayıt 0 şifreleme alanını okuyarak `.mobi`/`.azw3`/`.kf8` dosyalarında DRM tespit ettiğinde anlaşılır Türkçe hata döndürür. `src/main/office/parser.ts` LibreOffice olmadığında `.rtf` metnini doğrudan çıkarır. Renderer'da `MarkdownViewer` (DOMPurify temizlemeli önizleme + kaynak geçişi), `HtmlPreviewViewer` (`<iframe sandbox="">` + `default-src 'none'` CSP + kaynak geçişi), `SvgViewer` (`Görsel` / `Kaynak` sekmeleri), `NotebookViewer` (`.ipynb` hücre görünümü), `LogViewer` (seviye renklendirme ve filtre), `DiffViewer` (`+`/`-`/`@@` renklendirme) eklentileri ve `TextViewer` içinde `.json`/`.xml` katlanabilir ağaç görünümü (`StructuredTreeView`) sağlanmıştır.
- **Otomatik kapsam raporu (`scripts/coverage-report.ts`)**: `npm run coverage:report` çalıştırıldığında `src/renderer/src/viewers/registry.ts` kayıt defterini 12 kategoride 383 referans uzantıya karşı tarayarak `docs/FORMAT_COVERAGE.md` dosyasını (`Tam`, `Kısmi`, `Sadece Analiz`) günceller.

### Kapsam genişletme (sık kullanılan 40+ uzantı) ve Sürüm 1.0 sertleştirme

- **Önce/sonra kapsam karşılaştırması**: İlk taramada `383` referans uzantının dağılımı `Tam: 162, Kısmi: 56, Sadece Analiz: 165` iken; hafif, sıfır-bağımlılık veya mevcut yerleşik araçlara dayalı eklentilerle **`Tam: 250 (%65.3), Kısmi: 78 (%20.4), Sadece Analiz: 55 (%14.4)`** düzeyine yükseltilmiştir (`110` uzantı terfi etmiştir).
- **Kullanım sıklığına göre önceliklendirilen ilk 40 "Sadece Analiz" uzantısı ve seçilen çözümler**:
  1. Konfigürasyon ve günlük geliştirme (`env`, `conf`, `cfg`, `properties`, `jsonc`, `json5`, `dockerfile`, `makefile`, `cmake`, `gradle`) -> `TextViewer` + Monaco sözdizimi renklendirme (harici bağımlılık yok).
  2. Web / ön uç kaynakları (`scss`, `sass`, `less`, `mjs`, `cjs`, `cts`, `xsd`, `xsl`, `xslt`, `graphql`, `gql`) -> `TextViewer`.
  3. Kabuk / betik / altyapı (`cmd`, `bash`, `zsh`, `fish`, `psm1`, `vbs`, `tf`, `tfvars`, `hcl`, `proto`, `pyw`, `kts`, `pl`, `pm`, `fs`, `rst`, `adoc`, `tex`, `bib`, `asm`, `s`) -> `TextViewer`.
  4. Sıkıştırılmış arşiv ve uygulama paketleri (`gz`, `bz2`, `tbz2`, `xz`, `txz`, `zst`, `lz4`, `arj`, `lzh`, `msix`, `appx`, `war`) -> `ArchiveViewer` (yerleşik `yauzl` / `7zip-bin`) ve `ExecutableViewer` (`war` ZIP/JAR konteyner ayrıştırıcı).
  5. Ofis ve belgeler (`docm`, `dotx`, `pptm`, `xlsb`, `dot`, `xlt`, `pps`, `odg`) -> `OfficeViewer` (Mammoth/SheetJS ve isteğe bağlı LibreOffice).
  6. Görsel, Netpbm ve RAW (`jpe`, `jfif`, `cur`, `psb`, `nrw`, `srf`, `sr2`, `wbmp`, `pbm`, `pgm`, `ppm`) -> `ImageViewer` + yeni saf-JS `NetpbmViewer` (P1–P6 canvas).
  7. Medya, veritabanı, e-posta, altyazı, çalma listesi ve sertifika (`m4v`, `oga`, `ogv`, `aif`, `3g2`, `vob`, `asf`, `gpkg`, `mbtiles`, `azw`, `fts`, `dicom`, `mbox`, `ssa`, `sub`, `xspf`, `der`) -> `MediaViewer`, `DatabaseViewer` (`node:sqlite` salt okunur), `EbookViewer`, `ScientificViewer`, yeni `MboxViewer`, `SubtitleViewer`, `PlaylistViewer` ve `CertificateViewer`.
  - Ağır veya özel/sahipli formatlar (`max`, `c4d`, `dwg` tam 3B, `evtx`/`dmp`/`pdb`) kasıtlı olarak pakete dahil edilmemiş; `HexViewer` analizine veya `TASKS.md` altındaki isteğe bağlı bileşen adaylarına bırakılmıştır.
- **HTTP Range devam ettirme ve HEIC doğrulaması**: `ComponentManager` geçici kesintilerden sonra `.downloads/*.part` boyutunu okuyup `Range: bytes=<offset>-` başlığı (`206 Partial Content` / `416`) ile indirmeye devam eder; tamamlanınca dosya üzerinde SHA-256 hesaplanır. `test-fixtures/sample.heic` (`libheif` `example.heic`, `LGPL-3.0-or-later`) gerçek `ImageMagick` dekodlama testiyle doğrulandı.
- **Sürüm 1.0 kimlik, çoklu platform ve güvenlik duruşu (`src/shared/appMetadata.ts`)**: Ürün adı/kimliği merkezi sabitlerden yönetilir (`Opnexa Viewer` / `opnexa-viewer` / `io.github.ali8183.opnexaviewer` / `Ali8183/Opnexa-Viewer` / `1.0.0`). `BrowserWindow` `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true`, açılır pencere engelleme (`deny`), katı CSP ve `AboutModal` içi lisans bildirimleriyle yapılandırılmıştır. `src/main/index.ts` macOS `open-file` olayını ve yerel uygulama menüsünü (`createMacApplicationMenu`) yönetir; `src/main/safeOpen.ts` macOS (`.app`, `.command`, `.pkg`, `.dmg`) ve Linux (`.sh`, `.desktop`, `.AppImage`, `.run`) çalıştırılabilir/paket uzantılarını da dışa açmada engeller. `overrides.dompurify` ile üretim bağımlılıklarında (`npm audit --omit=dev`) **0 güvenlik açığı** elde edilmiştir; 58 bozuk/kesik/aşırı başlıklı senaryoyu test eden `robustness.test.ts` eklenmiştir.
- **İsteğe bağlı LGPL FFmpeg ve çok platformlu bileşen kayıt defteri (`src/main/components/registry.ts`, `src/main/convert/service.ts`)**: Paketlenen GPLv3 `ffmpeg-static`/`ffprobe-static` kaldırılmıştır. Windows x64 (`win64-lgpl-shared`, `81.596.952` bayt, SHA-256 `ad928fad...`) ve Linux x64 (`linux64-lgpl`, `56.603.036` bayt, SHA-256 `9740b386...`) için `BtbN/FFmpeg-Builds` **LGPL (`8.1.4`)** derlemesi isteğe bağlı bileşen olarak sunulur (`--enable-gpl` yok; H.264 MP4 dönüştürmesi BSD lisanslı `libopenh264` kullanır). Doğrulanmamış platform/mimari ikilileri (`darwin-arm64`, `darwin-x64` tümü; `linux-x64` LibreOffice/ImageMagick/Ghostscript) uydurma URL olmadan `"yapılandırılmadı"` durumu döndürür. Native oynatılabilen `.wav`/`.mp3`/`.mp4` yolları FFmpeg olmadan da çalışır; `TIFF`/`PSD`/`EXR` için ImageMagick kuruluysa öncelik ImageMagick'e verilir.
- **Dağıtım boyutları ve CI/Release akışı (`.github/workflows/`)**: `electron-builder.yml` üzerinden platform başına yalnızca geçerli `7zip-bin` ve `exiftool-vendored` (`.exe`/`.pl`) ikilileri paketlenir. FFmpeg/FFprobe'un isteğe bağlı bileşene taşınmasıyla Windows NSIS yükleyicisi `164,00 MiB` (`171.968.050` bayt) değerinden **`127,40 MiB` (`133.589.428` bayt)** değerine (**-36,60 MiB / -%22,3**), taşınabilir paket ise `146,51 MiB` (`153.631.725` bayt) değerinden **`114,32 MiB` (`119.870.528` bayt)** değerine (**-32,19 MiB / -%22,0**) inmiştir. `.github/workflows/ci.yml` `windows-latest`, `macos-latest` ve `ubuntu-latest` (Xvfb) üzerinde test+build+E2E çalıştırır; `.github/workflows/release.yml` ise `v*` etiketlerinde `SHA256SUMS.txt` ve `CHANGELOG.md` notlarıyla imzasız taslak GitHub Release üretir.
- **Sıfır Arka Plan Ağ Politikası İstisnaları (`src/main/updateCheck.ts`)**: Uygulama arka planda otomatik güncelleme kontrolü yapmaz; ağ erişiminin tek iki istisnası kullanıcının açıkça onayladığı SHA-256 doğrulamalı bileşen indirmeleri (`FFmpeg LGPL`, `ImageMagick`, `Ghostscript`, `LibreOffice`) ile **Hakkında** penceresindeki elle **"Güncellemeleri denetle"** düğmesidir (yalnız `api.github.com/repos/Ali8183/Opnexa-Viewer/releases/latest`, 10 sn zaman aşımı, 256 KiB yanıt sınırı ve `https://github.com/Ali8183/Opnexa-Viewer/releases` kilidi). E2E'de `TEST_COMPONENTS_DIR` kalıcı bileşen diziniyle gerçek `soffice.exe` (Türkçe `.docx` + `.doc` -> PDF) ve gerçek BtbN LGPL `ffmpeg.exe` (`.avi` + `.flv` -> MP4) doğrulanır (`44/44` E2E).

### İleri Format Eklentileri ve npm Kütüphane Araştırması (`chm`, `djvu`, `mdb/accdb`, `pst/ost`, `blend`, `STEP/IGES/BREP 3B`)

Her format için uygulama öncesinde npm kayıt defteri (sürüm, lisans, son yayın tarihi, açılmış boyut, bakım ve güvenlik durumu) incelendi:

| Format | Seçilen Paket | Sürüm | Lisans | Son Yayın Tarihi | Açılmış Boyut | Seçim Gerekçesi ve Güvenlik Notu |
| --- | --- | --- | --- | --- | --- | --- |
| `.chm` | `chmlib-ts` | `0.3.0` | `LGPL-2.1` | `2026-04-11` | `209 KiB` | `7zip-bin` içindeki `7za.exe` (`21.07`) `i` çıktısıyla CHM desteklemediği doğrulandığı için (`Chm` yalnız tam `7z.dll`'de var) bağımlılıksız saf TypeScript `chmlib-ts` seçildi. Kullanıcının LGPL-2.1 gereği kütüphaneyi değiştirebilmesi için `asarUnpack` ile ayrı tutularak `src/main/chm.ts` içinde dinamik `import()` ile yüklenir. `10.000` girdi, `100 MiB` toplam açılmış boyut (zip bomb), path traversal ve `10 MiB`/sayfa sınırı + `DOMPurify` + `<iframe sandbox="">` (`default-src 'none'`) uygulanır. |
| `.djvu` / `.djv` | `djvu-rs` | `0.46.0` | `MIT` | `2026-11-17` | `1.34 MiB` | `djvu` (`1.0.1`, 2016) ve `djvujs-dist` (`20.3 MiB`, 2023) yerine modern saf Rust WASM (`scalar` + `simd128`), bağımlılıksız ve küçük boyutlu `djvu-rs` seçildi. Vite ile yerel bundle edilip lazy yüklenir; CDN isteği yok. `image/vnd.djvu` MIME çakışmasını önlemek için `DjvuViewer` magic skoru `110` olarak tanımlandı. |
| `.mdb` / `.accdb` | `mdb-reader` | `3.2.2` | `MIT` | `2026-11-18` | `189 KiB` | Saf JS, salt okunur Jet3/Jet4 ve ACE okuyucu. Mevcut `DatabaseViewer` UI ile 100 satırlık sayfalama + arama paylaşır; `100 MiB` dosya sınırı ve parola korumalı dosyalarda net Türkçe uyarı içerir. |
| `.pst` / `.ost` | `pst-extractor` | `1.12.0` | `MIT` | `2026-01-07` | `460 KB` (`dist/`) | `example/` altındaki `45,8 MiB` örnek PST dosyaları `electron-builder.yml` ile hariç tutuldu. Dosya tanıtıcısı üzerinde seeks tabanlı çalışır (`500` klasör / `500` ileti/klasör / `512 KB` gövde önizleme sınırı), `DOMPurify` + `<iframe sandbox="">` kullanır. |
| `.blend` | `fzstd` + yerel ikili okuyucu | `0.1.1` | `MIT` | `2024-03-15` | `64 KiB` | Blender DNA/blok başlığı basit olduğundan özel başlık/blok okuyucu + `zstd` açma için küçük `fzstd` ve `zlib` (`gzip`) seçildi (`32 MiB` dosya / `64 MiB` açılmış tavan). Sürüm, işaretçi (`32/64-bit`), gömülü `TEST` küçük resmi (PNG) ve ID bloklarını listeler. |
| `STEP`/`IGES`/`BREP` 3B | `occt-import-js` | `0.0.23` | `LGPL-2.1` | `2024-12-03` | `7.60 MB` WASM | Bağımlılıksız OCCT WASM tessellator; `electron-builder.yml` ile C++/tools/test kaynakları hariç tutulur ve yalnız `dist/` `asarUnpack` ile ayrı/değiştirilebilir tutulur. Emscripten `embind` dinamik fonksiyon çağrısı gerektirdiği ve renderer CSP'sine `'unsafe-eval'` eklenmesi güvenlik açısından reddedildiği için `src/main/cadMesh.ts` üzerinden **ana süreçte** lazy çalışır ve `Three.js` + `OrbitControls`'a üçgenlenmiş tamponları aktarır. |

- **Güncel Kapsam Karşılaştırması (`npm run coverage:report`)**: `383` referans uzantı üzerinden önceki `Tam: 250 (%65.3), Kısmi: 78 (%20.4), Sadece Analiz: 55 (%14.4)` düzeyinden **`Tam: 259 (%67.6), Kısmi: 76 (%19.8), Sadece Analiz: 48 (%12.5)`** düzeyine yükseltilmiştir (`chm`, `djvu`, `pst`, `ost` doğrudan `Tam`, `mdb`, `accdb`, `blend` -> `Kısmi`, `step`, `stp`, `iges`, `igs`, `brep` ise `Kısmi -> Tam`). `npm audit --omit=dev` **0** açık bildirir.
- **Lisans Denetimi, MIT Lisansı ve Gizlilik Temizliği**: Proje kökünde `LICENSE` (`MIT`, `Copyright (c) 2026 alika`) ve `package.json` `"license": "MIT"` + `"author": "alika"` eklendi; paketli `ffmpeg-static`/`ffprobe-static` kaldırılarak kurulum paketindeki GPLv3 çakışması giderildi. ExifTool (`Artistic OR GPL`), `7za` (`LGPL-2.1+`) ve `chmlib-ts` / `occt-import-js` (`LGPL-2.1`) belgelenip tam metinleri `resources/licenses/` ve `resources/LICENSE` altına paketlendi. `git-filter-repo` ile `master` geçmişinden kişisel ad/yerel yollar temizlendi; `privacy.test.ts` çalışma ağacındaki tüm izlenen metin dosyalarında yerel kişisel kullanıcı yolları (`C:\Users\`, `/Users/`), bulut eşitleme klasörleri, gerçek ad kalıpları ve gizli anahtar sızıntısı olmadığını doğrular (`enron.pst` gerçek e-posta/boyut riski nedeniyle repoya dahil edilmez).

### Evrensel Dosya Dönüştürme Mimarisi (`src/main/exporter/`)

- **Eklenti Tabanlı Dönüştürücü Kayıt Defteri (`registry.ts`)**: Yüklü her dosya `inspectSourceFileForExport` ile incelendikten sonra 8 bağımsız dönüştürücü eklentisi (`imageExporter`, `mediaExporter`, `documentExporter`, `dataExporter`, `databaseExporter`, `gisExporter`, `archiveExporter`, `miscExporter`) hedeflerini raporlar; çakışan biçimlerde sıralama kuralı yerleşik (`builtin`) > kurulu bileşen > eksik/yapılandırılmamış bileşen önceliğini uygular.
- **Atomik Yazma ve Bütünlük Doğrulaması (`verify.ts`)**: `atomicConvertToFile` aynı dosya yoluna doğrudan üzerine yazmayı reddeder, dönüştürmeyi hedef klasördeki geçici dosyaya (`.opnexa-export-*`) yapar, `verifyConvertedOutput` ile boşluk ve hedef formata özgü magic-byte/yapı doğrulamasından (PNG, JPEG, WebP, BMP, PDF, ZIP/OOXML, 7z, GZ, TAR, WAV/FLAC/OGG/MP4/WebM/AVI, GLB, JSON/YAML/XML/VTT/RTF/PS-EPS) geçirdikten sonra atomik olarak hedefe taşır ve hata durumunda geçici kalıntıları temizler.
- **Desteklenen Dönüşüm Aileleri**:
  - **Görseller (`imageExporter.ts`)**: Saf JS `pngjs` / `Netpbm` (`ppm`) / BMP kodekleri, Electron `nativeImage`, `pdf-lib` (`PNG/JPEG -> PDF`) ile yerleşik dönüştürmeler; karmaşık/RAW formatlar için `ImageMagick Portable` (`policy.xml` ve `-limit` korumalı) ve `FFmpeg LGPL`.
  - **Medya (`mediaExporter.ts`)**: İsteğe bağlı `BtbN FFmpeg LGPL` ile video/ses dönüşümleri (`mp4` H.264 `libopenh264`, `webm`, `mkv`, `mov`, `avi`, `gif`, `mp3`, `wav`, `flac`, `ogg`, `opus`, `m4a`, `aiff`), `ffprobe` süre tabanlı ilerleme ve `AbortSignal` iptal desteği.
  - **Belge ve Tablolar (`documentExporter.ts`)**: Yerleşik `SheetJS` (`xlsx`/`ods`/`csv`/`tsv`/`json`/`jsonl`/`html`/`txt`), `mammoth` (`docx`/`docm`/`dotx` -> `html`/`md`/`txt`/`pdf`), `extractRtfText`, `parseOfficeDocument` (`pptx`), saf JS `extractTextFromPdfBuffer` (`pdf -> txt/md`), `pdf-lib` + `fontkit` Türkçe Unicode TTF gömmeli PDF üretimi (`src/main/office/parser.ts` içinde UTF-8 `decodeText` CSV/TSV okumasıyla birlikte) ve isteğe bağlı `Ghostscript -dSAFER` / izole profilli `LibreOffice`.
  - **Yapılandırılmış Veri, Arşiv, Veritabanı, GIS ve Diğer (`dataExporter.ts`, `archiveExporter.ts`, `databaseExporter.ts`, `gisExporter.ts`, `miscExporter.ts`)**: `json`/`jsonl`/`yaml`/`xml`/`toml`/`ini`/`ipynb`; `zip`/`tar`/`tar.gz`/`7z` (`10.000` girdi ve `500 MiB` açılmış boyut / yol atlama korumalı); salt okunur `sqlite`/`parquet`/`mdb` -> `xlsx`/`json`/`csv`/`tsv`/`sql`; `geojson`/`kml`/`gpx`; e-kitap (`fb2`/`epub`/`mobi`), altyazı (`srt`/`vtt`), çalma listesi (`m3u8`/`pls`/`xspf`), PIM (`ics`/`vcf`/`eml`), 3B/CAD (`stl`/`obj`/`ply`/`glb`, `dxf -> svg`) ve her bilinmeyen dosya için evrensel `zip`, `tar.gz`, `7z`, `hex.txt`, `base64.txt` dışa aktarımı.
- **IPC ve Arayüz (`src/main/index.ts`, `src/preload/index.ts`, `ConvertModal.tsx`)**: Yalnız yetkili dosya yollarında çalışan `export:getTargets`, `export:pickDestination`, `export:convert`, `export:cancel` IPC kanalları ve `export:progress` olayları; üst bilgi çubuğundaki **"Dönüştür…"** düğmesi (`Ctrl+Shift+S`), arama/kategori/motor rozetli `ConvertModal`, iptal edilebilir ilerleme çubuğu ve doğrudan **"Yeni Sekmede Aç"** / **"Klasörde Göster"** eylemleri.

### Uygulama İçi Çoklu Biçimli Dosya Düzenleme Mimarisi (`src/main/editor/`)

- **Atomik Kayıt ve Bayt Yamalama (`src/main/editor/fileWriter.ts`)**: `atomicWriteTextFile`, `atomicWriteBinaryFile` (`64 MiB` sınırı) ve `saveWorkbookFile` (`SheetJS` üzerinden `XLSX`, `ODS`, `CSV`, `TSV`) hedefle aynı klasörde geçici `.opnexa-edit-<uuid>.tmp` dosyası oluşturup atomik `rename()` ile yazar; hata anında geçici kalıntıyı siler. `patchBinaryBytes` ise kaynak kopyası üzerinde ofset ve `0–255` değer sınırını doğrulayarak yalnız değişen bayt konumlarını yamalar.
- **IPC Yetkilendirmesi (`src/main/index.ts`, `src/preload/index.ts`)**: `edit:saveText`, `edit:saveBinary`, `edit:saveWorkbook` ve `edit:patchHex` yalnız `requireAuthorizedPath` ile doğrulanmış dosyalara yazar; `"Farklı Kaydet"` işlemi `edit:pickSaveAsPath` üzerinden seçilen yolu ana süreçte yetkilendirdikten sonra döndürür (`TabItem.dirty` değişmeyen özgün sekme veya yeni sekme olarak açılır).
- **Kirli Sekme Koruması ve `Ctrl+S` (`tabs.ts`, `App.tsx`)**: Sekmeler `dirty` bayrağı taşır (`●` simgesi ve `"Kaydedilmemiş değişiklikler"` rozeti), `evictInactiveTabContents` kirli arka plan sekmelerini asla bellekten atmaz ve kapatma sırasında `"Kaydetmeden Kapat"` onay penceresi gösterilir. `Ctrl+S` etkin kirli sekme için `opnexa:save-active` özel olayını tetikler.
- **Görüntüleyici İçi Düzenleyiciler**: Her görüntüleyici varsayılan olarak salt okunurdur ve `"Düzenle"` / `"Bayt Düzenle"` düğmesiyle etkinleşir: `TextViewer` (Monaco düzenleme + JSON/XML sözdizimi denetimi; `5 MB` üstü kırpılmış dosyada salt okunur), `MarkdownViewer` / `HtmlPreviewViewer` / `SvgViewer` (`useEditableTextDocument` ortak kancasıyla bölünmüş düzenleyici + canlı `DOMPurify`/`sandbox=""` önizleme), `NotebookViewer` (`.ipynb` hücre ekleme/silme/sıralama/tür değiştirme), `OfficeViewer` (`.xlsx`/`.ods`/`.csv`/`.tsv` hücre/satır/sütun düzenleme), `ImageViewer` (`.png`/`.jpg`/`.webp`/`.bmp` canvas döndürme/çevirme/filtre/boyutlandırma ve yerel BMP kodlayıcı) ve `HexAnalysisView` (`Bayt Düzenle` ile ofset bazlı yamalama).

## Kararlar

- Sıfırdan parser yazmak yerine hazır kütüphaneler ve araçlar kullanılır.
- Yan araçlar: FFmpeg, ImageMagick, LibreOffice, Ghostscript, 7-Zip ve ExifTool.
- Büyük bileşenler uygulama paketine gömülmez; LibreOffice açık kullanıcı
  onayıyla, checksum doğrulanarak `userData/components` altına çıkarılır.
- Office tablolarında SheetJS'in resmi 0.20.3 dağıtımı kullanılır; eski npm
  `xlsx` sürümü kullanılmaz.
- ImageMagick portable binary'si yalnızca Windows x64 için resmi upstream
  arşivinden indirilir; SHA-256 doğrulanır ve güvenli policy ile çalıştırılır.
- Yeni bir format desteği, `src/renderer/src/viewers/` altında yeni bir viewer
  dosyası eklenerek sağlanır; çekirdek kodun değiştirilmesi hedeflenmez.
