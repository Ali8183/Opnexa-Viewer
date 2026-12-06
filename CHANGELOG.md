# Değişiklik Günlüğü (`CHANGELOG.md`)

## [1.0.0] - 2026-12-06

### İlk Kararlı Sürüm — **OpenAnyFile** (`io.openanyfile.app`)

Evrensel, çevrimdışı ve salt okunur masaüstü dosya görüntüleyici ve ikili analiz aracı.

#### Öne Çıkan Özellikler
- **Çoklu Format Kapsamı ([`docs/FORMAT_COVERAGE.md`](docs/FORMAT_COVERAGE.md))**: 12 kategoride **383** referans uzantının **%87,5'i** yerleşik görüntüleyiciler veya isteğe bağlı bileşenlerle açılır (**Tam: 259**, **Kısmi: 76**, **Sadece Analiz: 48**).
- **Metin, Kod & Yapılandırılmış Veri**: `Monaco Editor` (UTF-8 / UTF-16 / Windows-1254), DOMPurify temizlemeli `MarkdownViewer`, `sandbox=""` korumalı `HtmlPreviewViewer`, `NotebookViewer` (`.ipynb`), `LogViewer`, `DiffViewer`, `.json`/`.xml` katlanabilir ağaç görünümü (`StructuredTreeView`) ve 100+ kod/yapılandırma uzantısı.
- **Belgeler, Yardım & E-Kitap**: `PDF.js` ile yerli PDF, `Mammoth` ile `.docx`/`.docm`/`.dotx`, `SheetJS CE 0.20.3` ile `.xlsx`/`.xlsm`/`.xlsb`/`.xls`/`.xlt`/`.ods`/`.csv`/`.tsv`, `.pptx`/`.pptm` slayt ve not önizleme, hafif `.rtf` metin çıkarımı; `EbookViewer` (`epub`, `mobi`, `azw`, `azw3`, `kf8` DRM algılamalı, `fb2`, `cbz`, `cbr`); `ChmViewer` (`chmlib-ts` + DOMPurify/`sandbox=""` iframe + `.hhc` içindekiler), `DjvuViewer` (yerel `djvu-rs` WASM sayfa oluşturma + zoom) ve `FontViewer` (`ttf`, `otf`, `woff`, `woff2`).
- **Görseller, Vektör, RAW & Medya**: Yerel görseller, saf-JS `NetpbmViewer` (`pbm`, `pgm`, `ppm`), sekmeli `SvgViewer`, ExifTool gömülü RAW önizleme, FFprobe + `app-file://` medya akışı ve FFmpeg dönüştürme önbelleği.
- **Arşivler, 3B/CAD, Veritabanı, Posta, GIS, Bilimsel & İkili Analiz**: Çıkarma yapmadan arşiv/disk imajı listeleme (`zip`, `tar`, `gz`, `bz2`, `xz`, `zst`, `7z`, `rar`, `msix`, `appx`, `iso` vb.), `Three.js` 3B modeller, 2B katmanlı `.dxf`, `occt-import-js` (ana süreç B-Rep üçgenleştirme) + `Three.js` etkileşimli `STEP`/`IGES`/`BREP` 3B ağ önizlemesi, `BlendViewer` (`.blend` başlık, gzip/zstd desteği, gömülü küçük resim, ID/SDNA blokları), `SQLite`/`GeoPackage`/`MBTiles`/`Parquet` ve Access (`.mdb`/`.accdb` salt okunur), Outlook `PstViewer` (`.pst`/`.ost` klasör ağacı, ileti/ek ve sandbox'lı HTML önizleme), `GeoJSON`/`KML`/`GPX`/`Shapefile`, `HDF5`/`NetCDF`/`FITS`/`DICOM`/`NumPy`/`MATLAB`, çalıştırılabilir (`PE`/`ELF`/`Mach-O`/`WASM`/`class`/`jar`/`war`/`apk`/`dex`) ve her dosya için akışlı `Hex | Strings | Entropi | Bilgi (MD5/SHA-1/SHA-256)` görünümü.
- **İsteğe Bağlı Bileşen Yöneticisi**: HTTPS alan adı doğrulamalı, SHA-256 kontrollü ve HTTP `Range` kaldığı yerden devam (resume) destekli **ImageMagick (`7.1.2-36`)**, **Ghostscript (`10.08.0`, `-dSAFER` zorunlu)** ve **LibreOffice (`26.2.7.3`)** indiricisi.
- **Çoklu Sekme, Klasör Gezgini, Tema & Dayanıklılık**: Sürükle-bırak, çoklu sekme belleği, lazy klasör gezgini, Koyu/Açık/Sistem teması, Türkçe/İngilizce arayüz, `ViewerErrorBoundary`, 58 senaryolu bozuk dosya dayanıklılığı, depo içi gizlilik taraması ve `Hakkında` ekranında elle `"Güncellemeleri denetle"` düğmesi ile üçüncü taraf lisans bildirimleri.
- **Lisans & Güvenlik Sıkılaştırması**: Proje kaynak kodu [**MIT Lisansı**](LICENSE) altında yayımlanır (`resources/LICENSE` ve `resources/licenses/` paketlenmiştir; LGPL-2.1 `chmlib-ts` ve `occt-import-js` ayrı `asarUnpack` modülleri olarak tutulur). `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true`, açılır pencere engelleme ve katı CSP (`default-src 'self'; script-src 'self' 'wasm-unsafe-eval'`, `'unsafe-eval'` yok). Üretim bağımlılıklarında (`npm audit --omit=dev`) 0 bilinen açık.

#### Bilinen Sınırlar
- Kod imzalama sertifikası bulunmadığından Windows SmartScreen uyarısı gösterebilir.
- `.dwg` doğrudan çizilmez (sürüm başlığı, gömülü küçük resim ve metadata gösterilir); `.blend` yalnızca başlık, `TEST` küçük resmi ve blok yapısını gösterir (tam 3B sahne çizimi yoktur).
- Şifreli/DRM korumalı `.mobi`/`.azw`/`.azw3`/`.kf8`, parola korumalı/şifreli `.mdb`/`.accdb` ve Python `.pkl`/`.pickle` dosyaları güvenlik ve teknik kısıtlar nedeniyle yüklenmez.
- `.evtx`, `.dmp`, `.pdb`, `.vsdx`, `.pcap`/`.pcapng` ve yerel tam sahneli `.max`/`.c4d` uzantıları `HexViewer` (`Hex | Strings | Entropi | Bilgi`) düzeyinde analiz edilir.
