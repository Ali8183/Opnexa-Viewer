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
  - **STEP / IGES / BREP**: İlk 256 KB'tan `FILE_DESCRIPTION`, `FILE_NAME`, `FILE_SCHEMA`, IGES Start/Global veya `DBRep_DrawableShape` başlıklarını çıkarır; 3B geometri için ağır `opencascade.js` isteğe bağlı bileşen adayı olarak bırakılmıştır.
- **ScientificViewer (`src/renderer/src/viewers/scientificViewerPlugin.ts`)**:
  - **HDF5 & NetCDF (`.h5`, `.hdf5`, `.hdf`, `.nc`, `.cdf`)**: `h5wasm` (14,05 MiB, WASM bağımlılığı) yerine boyut ve başlangıç maliyetini düşük tutmak için aktif bakımlı ve WASM gerektirmeyen saf JavaScript **`jsfive`** (1,56 MiB, tek bağımlılık `pako`) ve **`netcdfjs`** (64 KiB, `iobuffer`) seçilmiştir. Grup/veri seti ağacı (500 düğüm sınırı), öznitelikler, şekil, veri tipi ve ilk 100 değer önizlenir; dosya boyutu sınırı 64 MiB'dir.
  - **FITS (`.fits`, `.fit`)**: 2880 baytlık HDU bloklarını ve başlık kartlarını ayrıştırır; ilk 2B görüntü HDU'sunu Min-Max veya ZScale (%2–%98) ölçeklemeyle `<canvas>`'a çizer.
  - **DICOM (`.dcm`)**: `dicom-parser` (534 KiB, bağımlılıksız) ile etiket tablosu ve sıkıştırılmamış piksel önizlemesi sunar. Hasta kimlik alanları (`PatientName`, `PatientID`, doğum tarihi, cinsiyet, adres) varsayılan olarak maskelenir, yerel “Göster” düğmesiyle açılır ve hiçbir ağ isteği yapılmaz.
  - **NumPy / Pickle / MATLAB**: `.npy`/`.npz` başlık/şekil/dtype ve ilk 100 değer okunur (`O` object dtype güvenlik nedeniyle reddedilir). `.pkl`/`.pickle` dosyaları rastgele kod çalıştırma riski nedeniyle **asla yüklenmez**, uyarı ve Hex/Analiz seçeneği gösterilir. `.mat` dosyalarında v7.3 (`jsfive` HDF5 yolu) ve v5 (`miMATRIX` / sınırlı `zlib` açma) değişkenleri listelenir.
- **Eski ve nadir format eklentileri (`src/main/legacyFormats.ts` + `src/renderer/src/viewers/*ViewerPlugin.ts`)**: `.torrent` (sınırlı bencode), `.ics`/`.vcf`, `.eml`/`.msg` (DOMPurify + `sandbox=""` + `default-src 'none'` CSP iframe), `.plist` (`bplist-parser` + XXE kapalı `fast-xml-parser`), `.reg`, `.lnk`, `.url`/`.desktop`, `.pem`/`.crt`/`.cer` (`node:crypto` `X509Certificate`, `.pem` içindeki `PRIVATE KEY` tamamen maskelenir), `.har`, `.jsonl`/`.ndjson`, `.srt`/`.vtt`/`.ass` ve `.m3u`/`.m3u8`/`.pls` ayrı küçük eklentiler olarak kaydedilmiştir; `DatabaseViewer` ayrıca `.db3`, `.s3db` ve `.sl3` uzantılarını da kapsar. Hiçbir eklenti dosyayı çalıştırmaz veya ağ isteği yapmaz.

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
