# Değişiklik Günlüğü (`CHANGELOG.md`)

## [1.1.0] - 2027-01-01

### Evrensel Dosya Dönüştürme, Uygulama İçi Düzenleme ve Paket Sertleştirme

- **Evrensel Kayıpsız / İçerik Koruyan Dosya Dönüştürücü (`ConvertModal`, `Ctrl+Shift+S`)**:
  - Modüler `src/main/exporter/` eklenti sistemiyle görseller (`png`/`jpg`/`webp`/`bmp`/`tiff`/`gif`/`ico`/`avif`/`tga`/`ppm` <-> birbirleri ve `pdf`), ses/video (isteğe bağlı LGPL `FFmpeg`), belge/tablolar (`xlsx`/`ods`/`csv`/`tsv`/`json`/`jsonl`/`html`/`txt`/`pdf`, `docx`/`rtf`/`pptx`/`md`/`html`, `pdf -> txt/md`, `Ghostscript -dSAFER`, `LibreOffice`), yapılandırılmış veri (`json`/`yaml`/`xml`/`toml`/`ini`/`ipynb`), arşivler (`zip`/`tar`/`tar.gz`/`7z` zip-bomb ve yol atlama korumalı), veritabanları (`sqlite`/`parquet`/`mdb`), GIS (`geojson`/`kml`/`gpx`), e-kitap/altyazı/çalma listesi/PIM/3B/CAD ve tüm bilinmeyen ikili dosyalar için `zip`/`tar.gz`/`7z`/`hex.txt`/`base64.txt` dönüştürme.
  - Tüm dönüştürmeler geçici dosya üzerinden boşluk ve magic-byte doğrulamasından sonra atomik olarak kaydedilir; kaynak dosyanın üzerine doğrudan yazma reddedilir.
- **Çoklu Biçimli Uygulama İçi Dosya Düzenleme (`Düzenle`, `Ctrl+S`)**:
  - Varsayılan salt okunurluk korunarak açık seçmeli düzenleme modu eklendi: `TextViewer` (Monaco + `.json`/`.xml` canlı sözdizimi denetimi), `MarkdownViewer` (bölünmüş düzenleyici + canlı `DOMPurify` önizleme), `HtmlPreviewViewer` (`<iframe sandbox="">`), `SvgViewer`, `NotebookViewer` (`.ipynb` hücre ekleme/silme/sıralama/tür değiştirme), `OfficeViewer` (`xlsx`/`ods`/`csv`/`tsv` satır içi hücre + satır/sütun düzenleme), `ImageViewer` (`png`/`jpg`/`webp`/`bmp` döndürme/çevirme/filtre/boyutlandırma + yerel BMP kodlayıcı) ve `HexAnalysisView` (1 KB sayfalı bayt yamalama).
  - Kirli sekme (`●`) göstergesi, `"Kaydedilmemiş değişiklikler"` rozeti, bellek boşaltımından koruma ve kapatırken `"Kaydetmeden Kapat"` onay penceresi.
- **Düzeltmeler ve Güvenlik Sertleştirmesi**:
  - `src/main/office/parser.ts`: CSV/TSV dosyaları `decodeText` UTF-8 ile okunarak Türkçe karakter bozulması (`mojibake`) giderildi.
  - `electron-builder.yml`: Paketli uygulamada ana süreçten yüklenen `dxf-parser` modülünün dışlanma hatası düzeltildi.
  - `src/main/index.ts`: `export:convert` ve `edit:pickSaveAsPath` çıktıları `realpath` ile yetkilendirilmiş kanonik yol olarak döndürülür (macOS `/var -> /private/var` uyumu).
  - `1 GB` binary `Strings` OOM düzeltmesi (`src/main/analysis.ts`), paketli uygulamada DevTools/remote-debugging kilidi ve çok platformlu `.github/workflows/smoke.yml` eklendi.

## [1.0.0] - 2026-12-06

### İlk Kararlı Sürüm — **Opnexa Viewer** (`io.github.ali8183.opnexaviewer`)

Evrensel, çevrimdışı ve salt okunur çok platformlu masaüstü dosya görüntüleyici ve ikili analiz aracı.

#### Öne Çıkan Özellikler
- **Çok Platformlu Yapı (Windows, macOS, Linux)**: `win32-x64` (`nsis`, `portable`), `darwin-arm64` / `darwin-x64` (`dmg`, `zip` imzasız) ve `linux-x64` (`AppImage`, `deb`) hedefleri; macOS `open-file` / uygulama menüsü, platforma özgü çalıştırılabilir güvenlik listesi (`.app`, `.command`, `.pkg`, `.dmg`, `.sh`, `.desktop`, `.appimage`, `.run`) ve platform+mimari duyarlı isteğe bağlı bileşen kayıt defteri (`yapılandırılmadı` durumunda otomatik Hex fallback).
- **Çoklu Format Kapsamı ([`docs/FORMAT_COVERAGE.md`](docs/FORMAT_COVERAGE.md))**: 12 kategoride **383** referans uzantının **%87,5'i** yerleşik görüntüleyiciler veya isteğe bağlı bileşenlerle açılır (**Tam: 259**, **Kısmi: 76**, **Sadece Analiz: 48**).
- **Metin, Kod & Yapılandırılmış Veri**: `Monaco Editor` (UTF-8 / UTF-16 / Windows-1254), DOMPurify temizlemeli `MarkdownViewer`, `sandbox=""` korumalı `HtmlPreviewViewer`, `NotebookViewer` (`.ipynb`), `LogViewer`, `DiffViewer`, `.json`/`.xml` katlanabilir ağaç görünümü (`StructuredTreeView`) ve 100+ kod/yapılandırma uzantısı.
- **Belgeler, Yardım & E-Kitap**: `PDF.js` ile yerli PDF, `Mammoth` ile `.docx`/`.docm`/`.dotx`, `SheetJS CE 0.20.3` ile `.xlsx`/`.xlsm`/`.xlsb`/`.xls`/`.xlt`/`.ods`/`.csv`/`.tsv`, `.pptx`/`.pptm` slayt ve not önizleme, hafif `.rtf` metin çıkarımı; `EbookViewer` (`epub`, `mobi`, `azw`, `azw3`, `kf8` DRM algılamalı, `fb2`, `cbz`, `cbr`); `ChmViewer` (`chmlib-ts` + DOMPurify/`sandbox=""` iframe + `.hhc` içindekiler), `DjvuViewer` (yerel `djvu-rs` WASM sayfa oluşturma + zoom) ve `FontViewer` (`ttf`, `otf`, `woff`, `woff2`).
- **Görseller, Vektör, RAW & Medya**: Yerel görseller, saf-JS `NetpbmViewer` (`pbm`, `pgm`, `ppm`), sekmeli `SvgViewer` (Görsel + Kaynak), ExifTool gömülü RAW önizleme, güvenli `app-file://` medya akışı ve isteğe bağlı **BtbN FFmpeg (`8.1.4`, LGPL / OpenH264)** bileşeniyle medya dönüştürme / FFprobe akış analizi.
- **Arşivler, 3B/CAD, Veritabanı, Posta, GIS, Bilimsel & İkili Analiz**: Çıkarma yapmadan arşiv/disk imajı listeleme (`zip`, `tar`, `gz`, `bz2`, `xz`, `zst`, `7z`, `rar`, `msix`, `appx`, `iso` vb.), `Three.js` 3B modeller, 2B katmanlı `.dxf`, `occt-import-js` (ana süreç B-Rep üçgenleştirme) + `Three.js` etkileşimli `STEP`/`IGES`/`BREP` 3B ağ önizlemesi, `BlendViewer` (`.blend` başlık, gzip/zstd desteği, gömülü küçük resim, ID/SDNA blokları), `SQLite`/`GeoPackage`/`MBTiles`/`Parquet` ve Access (`.mdb`/`.accdb` salt okunur), Outlook `PstViewer` (`.pst`/`.ost` klasör ağacı, ileti/ek ve sandbox'lı HTML önizleme), `GeoJSON`/`KML`/`GPX`/`Shapefile`, `HDF5`/`NetCDF`/`FITS`/`DICOM`/`NumPy`/`MATLAB`, çalıştırılabilir (`PE`/`ELF`/`Mach-O`/`WASM`/`class`/`jar`/`war`/`apk`/`dex`) ve her dosya için akışlı `Hex | Strings | Entropi | Bilgi (MD5/SHA-1/SHA-256)` görünümü.
- **İsteğe Bağlı Bileşen Yöneticisi**: HTTPS alan adı doğrulamalı, SHA-256 kontrollü ve HTTP `Range` kaldığı yerden devam (resume) destekli **FFmpeg LGPL (`8.1.4`)** (Windows x64 & Linux x64), **ImageMagick (`7.1.2-36`, Win64)**, **Ghostscript (`10.08.0`, Win64, `-dSAFER` zorunlu)** ve **LibreOffice (`26.2.7.3`, Win64)** indiricisi.
- **Çoklu Sekme, Klasör Gezgini, Tema & Dayanıklılık**: Sürükle-bırak, çoklu sekme belleği, lazy klasör gezgini, Koyu/Açık/Sistem teması, Türkçe/İngilizce arayüz, `ViewerErrorBoundary`, 58 senaryolu bozuk dosya dayanıklılığı, depo içi gizlilik taraması ve `Hakkında` ekranında `Ali8183/Opnexa-Viewer` için elle `"Güncellemeleri denetle"` düğmesi ile üçüncü taraf lisans bildirimleri.
- **Lisans & Güvenlik Sıkılaştırması**: Proje kaynak kodu [**MIT Lisansı**](LICENSE) altında yayımlanır (`Copyright (c) 2026 alika`); paketli GPLv3 `ffmpeg-static`/`ffprobe-static` kaldırılarak kurulum paketindeki GPLv3 çakışması giderilmiştir (`resources/LICENSE` ve `resources/licenses/` paketlenmiştir; LGPL-2.1 `chmlib-ts` ve `occt-import-js` ayrı `asarUnpack` modülleri olarak tutulur). `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true`, açılır pencere engelleme ve katı CSP (`default-src 'self'; script-src 'self' 'wasm-unsafe-eval'`, `'unsafe-eval'` yok). Üretim bağımlılıklarında (`npm audit --omit=dev`) 0 bilinen açık.
- **GitHub Actions CI & Taslak Sürüm Otomasyonu**: `.github/workflows/ci.yml` (`windows-latest`, `macos-latest`, `ubuntu-latest`) ve `.github/workflows/release.yml` (`v*` etiketlerinde `SHA256SUMS.txt` ile draft release).

#### Bilinen Sınırlar
- Kod imzalama sertifikası ve Apple notarization bulunmadığından ilk çalıştırmada Windows SmartScreen, macOS Gatekeeper veya Linux `chmod +x` adımı gerekebilir.
- `.dwg` doğrudan çizilmez (sürüm başlığı, gömülü küçük resim ve metadata gösterilir); `.blend` yalnızca başlık, `TEST` küçük resmi ve blok yapısını gösterir (tam 3B sahne çizimi yoktur).
- Şifreli/DRM korumalı `.mobi`/`.azw`/`.azw3`/`.kf8`, parola korumalı/şifreli `.mdb`/`.accdb` ve Python `.pkl`/`.pickle` dosyaları güvenlik ve teknik kısıtlar nedeniyle yüklenmez.
- `.evtx`, `.dmp`, `.pdb`, `.vsdx`, `.pcap`/`.pcapng` ve yerel tam sahneli `.max`/`.c4d` uzantıları `HexViewer` (`Hex | Strings | Entropi | Bilgi`) düzeyinde analiz edilir.
