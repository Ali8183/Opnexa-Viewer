# Görevler

## Yapıldı

- README’ye İngilizce hızlı başlangıç ve masaüstü testlerinden STEP, SQLite, entropi ve JSON ekran örnekleri eklendi.

- Electron + React + TypeScript iskeleti.
- Viewer arayüzü ve registry.
- İlk 64 KB veriyi gösteren HexViewer fallback.
- Ana süreçte dosya okuma ve preload üzerinden IPC köprüsü.
- Dosya Aç iletişim kutusu.
- Magic bytes, uzantı ve içerik analiziyle format tespiti.
- Sürükle-bırak ile dosya açma.
- Test altyapısı (Vitest).
- Viewer plugin registry ve en yüksek skorla seçim.
- Monaco tabanlı, salt okunur TextViewer; UTF-8/UTF-16/Windows-1254 desteği.
- Yakınlaştırma, kaydırma ve sığdırma kontrolleri olan ImageViewer.
- Viewer seçimi, encoding ve viewer render testleri.
- Web/node TypeScript proje listelerindeki shared dosya hatasının düzeltilmesi.
- Playwright Electron E2E altyapısı ve ekran görüntülü senaryolar.
- PDF.js PDF viewer (sayfa gezinme, yakınlaştırma, şifre hataları).
- Güvenli app-file protokolüyle akış sağlayan ses/video viewer.
- ZIP, TAR/TAR.GZ, 7z ve RAR arşiv listeleme viewer'ı; 10.000 girdi sınırı.
- Viewer, arşiv sınırı ve medya protokolü güvenlik testleri.
- FFmpeg, FFprobe, ExifTool ve 7-Zip sidecar kayıt sistemi; paketleme ve lisans
  notları.
- Güvenli `execFile` çalıştırıcısı: timeout, iptal, çıktı limiti ve eksik araç
  durumları.
- 500 MB sınırlandırmalı dönüştürme cache'i, IPC ilerleme/iptal ve FFprobe
  medya bilgileri.
- FFmpeg medya/görsel dönüştürme: MP4 (H.264/AAC), MP3 ve PNG çıktıları.
- Açılır, arama yapılabilen Dosya Hakkında metadata paneli; metadata ana
  süreçte, yerel olarak ve talep üzerine okunur.
- Sidecar çalıştırma, cache, FFprobe, metadata, dönüştürme ve özel karakterli
  dosya yolları için birim testleri.
- FFmpeg AVI dönüştürme, TIFF önizleme ve ExifTool metadata akışı için Electron
  E2E senaryoları.
- SHA-256 doğrulamalı Windows x64 portable ImageMagick ve kısıtlayıcı policy.xml.
- ImageMagick ile özel görsel dönüşümü, sayfa sayımı ve çok sayfalı TIFF gezinme.
- ExifTool gömülü JPEG önizleme seçimi ve RAW hata/fallback akışı.
- FontViewer: TTF/OTF/WOFF/WOFF2/TTC metadata, glifler ve bellek içi önizleme.
- EbookViewer: EPUB/MOBI/AZW3/FB2 ve CBZ/CBR içerikleri; EPUB sandbox ve ağ
  kısıtlamaları.
- ImageMagick güvenlik, çok sayfalı dönüşüm, RAW seçimi, font/ebook parser ve
  Electron E2E testleri.
- Kullanıcı onaylı isteğe bağlı bileşen altyapısı: HTTPS alan adı allowlist'i,
  yönlendirme denetimi, SHA-256/boyut doğrulaması, indirme ilerlemesi/iptali,
  atomik kurulum, durum ve kaldırma IPC'leri.
- DOCX hafif önizlemesi: Mammoth HTML çıktısı DOMPurify ile temizlenir ve
  ağ/scriptsiz sandbox iframe'de gösterilir.
- XLS/XLSX/XLSM/ODS/CSV/TSV hafif viewer'ı: resmi SheetJS CE 0.20.3,
  hesaplanmış hücre değerleri, sayfa sekmeleri, satır sanallaştırma ve
  100.000 satır/1.000.000 hücre sınırı.
- PPTX slayt metin/notları önizlemesi ve Office ZIP/XML zip-bomb, DTD/entity
  güvenlik sınırları.
- DOCX ZIP imzasında Office viewer'ın arşiv viewer'ına tercih edilmesi ve PPTX
  konuşmacı notlarının önizlemede açık gösterilmesi.
- İsteğe bağlı LibreOffice 26.2.7 MSI'nın SHA-256 sonrası `msiexec /a` ile
  kullanıcı bileşen klasörüne çıkarılması; izole profille makro kapalı
  PDF dönüşümü ve mevcut PdfViewer'a aktarım.
- Bileşenler ekranı, Office dosyası için indirme/Hex tercihi ve indirme iptali.
- Bileşen indirme, Office parser/güvenlik, LibreOffice komut ve Office viewer
  birim/E2E testleri.
- Windows x64 `electron-builder --dir` çıktısında sidecar payload'ının
  744.220.417 bayt / 709,74 MiB ve toplam unpacked uygulamanın
  1.358.868.954 bayt / 1.295,92 MiB olarak ölçülmesi; ImageMagick'i opsiyonel
  yapmanın teorik tasarrufunun raporlanması.
- Three.js loader'larıyla 3D ModelViewer; aynı klasörle sınırlı model kaynakları,
  Orbit kontrolleri ve model ölçümleri.
- SQLite salt-okunur ve Parquet önizlemeli DatabaseViewer; sayfalı satır
  görünümü ve arama.
- GeoJSON, TopoJSON, KML/KMZ, GPX ve Shapefile için çevrimdışı GISViewer;
  koordinat düzleminde çizim ve özellik tablosu.
- `shpjs` Node/Electron başlangıç hatasının dinamik ESM yüklemesiyle giderilmesi;
  ModelViewer ve GISViewer Electron E2E doğrulaması.
- `electron-builder.yml` içinde `win.files` ile `ffprobe-static` ve `7zip-bin`
  diğer platform ikililerinin hariç tutulması (yan araç toplamı 709,74 MiB'den
  424,11 MiB'ye indirildi).
- LibreOffice bileşeninin kalıcı `downloadarchive.documentfoundation.org`
  26.2.7.3 URL'sine sabitlenmesi, `.msi.sha256` doğrulaması ve `.ppt` E2E
  senaryosunun eklenmesi.
- `ExecutableViewer`: PE (`pe-library`), ELF (`elfy`), Mach-O/Universal (`macho`),
  WASM, Java `.class`/`.jar`, Android `.dex`/`.apk` başlık, bölüm entropisi,
  import/export, imza varlığı ve paketleyici ipucu incelemesi.
- `DiskImageViewer`: 7-Zip ile imaj içerik listeleme ve başarısızlıkta MBR/GPT
  bölüm tablosu + FAT/NTFS/ext/ISO9660/konteyner imza tespiti.
- Evrensel Dosya Analizi (`HexViewer`): `Hex | Strings | Entropi | Bilgi`
  sekmeleri, chunk okuma, `Ctrl+G` offset atlama, hex/metin arama, ASCII/UTF-16LE
  strings çıkarımı, SVG Shannon entropi grafiği ve akışlı MD5/SHA-1/SHA-256.
- `ELECTRON_RUN_AS_NODE=1` oturum değişkenini alt süreçte temizleyen
  `scripts/run-without-run-as-node.mjs` sarmalayıcısı ve tüm viewer hatalarında
  otomatik Analiz (HexViewer) düşüşü.
- `CadViewer`: `dxf-parser` ile 2B DXF çizimi (katman aç/kapat, yakınlaştırma,
  kaydırma, sığdırma, sınır kutusu), DWG sürüm/thumbnail/ExifTool bilgisi ve
  STEP/IGES/BREP başlık incelemesi.
- `ScientificViewer`: `jsfive` (HDF5), `netcdfjs` (NetCDF), FITS başlık/2B
  canvas (Min-Max/ZScale), `dicom-parser` (maskeli hasta alanları + piksel
  önizleme), NumPy `.npy`/`.npz`, Pickle güvenlik engeli ve MATLAB v5/v7.3.
- Eski ve nadir format eklentileri: `.torrent`, `.ics`/`.vcf`, `.eml`/`.msg`
  (sandbox HTML iframe), `.plist` (binary/XML), `.reg`, `.lnk`, `.url`/`.desktop`,
  `.pem`/`.crt`/`.cer` (özel anahtar maskeleme), `.har`, `.jsonl`/`.ndjson`,
  `.srt`/`.vtt`/`.ass`, `.m3u`/`.m3u8`/`.pls` ve ek SQLite uzantıları
  (`.db3`/`.s3db`/`.sl3`).
- Paketleme ve boyut küçültme:
  - `dist/win-unpacked` ilk 40 dosya/klasör ve `app.asar` boyut analizi
    (`ARCHITECTURE.md`).
  - `electron-builder.yml` ile gereksiz dosya/dil paketlerinin (`electronLanguages:
    ['tr', 'en-US']`), renderer bağımlılıklarının, source map, `.d.ts` ve
    `@napi-rs/canvas` kalıntılarının hariç tutulması; `compression: maximum`,
    NSIS (`oneClick: false`, kurulum klasörü seçimi) ve `portable` hedefleri.
  - `TextViewer` (Monaco), `ModelViewer` (Three.js) ve `PdfViewer` (PDF.js)
    bileşenlerinin dinamik `import()` / `React.lazy` ile tembel yüklenmesi.
  - ImageMagick 7.1.2-36'nın isteğe bağlı `.7z` bileşenine taşınması
    (`7zip-bin` ile kurulum, `policy.xml` ve `-limit` korumalı, FFmpeg
    `tif`/`tiff`/`psd` fallback korunarak).
  - Gerçek NSIS sessiz kurulum, Playwright başlatma/dosya açma ve kaldırma
    doğrulaması (setup EXE: 161,05 MiB / 168,88 MB).
- Sekmeler, klasör gezgini, son açılanlar, tema/i18n, ayarlar ve dayanıklılık:
  - Çoklu dosya açma (`Dosya Aç` multi-select ve çoklu sürükle-bırak), sekme
    çubuğu (simge, yükleme/hata durumu, orta tık/`×`/`Ctrl+W`, `Ctrl+Tab`,
    sürükleyerek sıralama, aynı dosyada mevcut sekmeye geçiş), arka plan sekme
    içeriği boşaltma ve sekme bazlı görüntüleme durumu (`zoom`, kaydırma).
  - Sol klasör gezgini (`src/main/folder.ts` + `FolderExplorer.tsx`): ana
    süreçte tek seviye lazy okuma, yol geçişi/symlink döngüsü/izin koruması,
    5.000 girdi sınırı, boyut/tür sütunu ve ada göre filtreleme.
  - Boş durumda `WelcomeScreen`: `Dosya Aç`, `Klasör Aç`, `userData`'da en fazla
    20 son açılan dosya/klasör (`AppStore`), format kategorileri özeti; tek
    örnek kilidi (`requestSingleInstanceLock`), CLI argümanıyla açma ve
    `build/installer.nsh` içinde varsayılan olarak seçili olmayan isteğe bağlı
    Windows "Birlikte Aç" kaydı.
  - Koyu/açık/sistem teması, Türkçe/İngilizce `i18n` sözlüğü, ayarlar modalı
    (varsayılan Strings uzunluğu, metin yazı tipi boyutu, son açılanları
    temizle, bileşenler bağlantısı) ve `?` / `Ctrl+,` kısayol penceresi.
  - Sekme bazlı `Dosya Hakkında` paneli: yol/hash/metadata kopyalama,
    `shell.showItemInFolder` ve çalıştırılabilir/betik engel listeli
    (`safeOpen.ts`) `shell.openPath`.
  - Dayanıklılık: `ViewerErrorBoundary` (çöken sekme otomatik `Analiz`e düşer),
    `AppLogger` (`userData/logs` altında 5 dosyalı döngülü hata kaydı, dosya
    içeriksiz), 30 dosya aç-kapat döngüsü E2E bellek kontrolü (`+11,1 MiB` RSS /
    `+0,3 MiB` heap).
- Gerçek ağ indirme doğrulaması ve dayanıklılık:
  - `ComponentManager` içine geçici ağ hatalarında (`ECONNRESET`, `ETIMEDOUT`,
    `EPIPE` vb.) 3 denemeli yeniden indirme ve 30 sn soket zaman aşımı eklendi.
  - ImageMagick 7.1.2-36 portable Windows x64 arşivi (`12.205.968` bayt,
    SHA-256 doğrulamalı) GitHub'dan gerçek ağ üzerinden indirilip `.7z` açımı ve
    gerçek `.tga -> .png` dönüşümü doğrulandı.
  - LibreOffice 26.2.7.3 (`downloadarchive.documentfoundation.org`, HTTP 200,
    `373.121.024` bayt, `.msi.sha256` doğrulamalı) gerçek bağlantısı sınandı.
- Ghostscript 10.08.0 (`gs10080w64.exe`, SHA-256 doğrulamalı, `AGPL-3.0-or-later`)
  isteğe bağlı bileşeni eklendi; `-dSAFER` zorunlu ve `-dNOSAFER` yasak
  kılınarak `.eps`, `.ps` ve PostScript `.ai` dosyaları PDF'e dönüştürülüp
  `PostScriptViewer` / `PdfViewer` ile gösterilir.
- `EbookViewer`: `.mobi`, `.azw3` ve `.kf8` desteği pekiştirildi; PDB kayıt 0
  şifreleme alanı üzerinden DRM algılaması ve kullanıcı dostu Türkçe DRM hatası
  eklendi.
- Hafif metin ve zengin biçim eklentileri:
  - LibreOffice kurulu değilken `.rtf` dosyaları için hafif RTF metin çıkarımı
    (`parseRtfDocument`).
  - `MarkdownViewer` (`.md`/`.markdown`, DOMPurify ile script temizleme +
    `Kaynağı göster`), `HtmlPreviewViewer` (`.html`/`.htm`, `<iframe sandbox="">`
    ve uzak içerik/script engelleyici CSP + `Kaynağı göster`), `SvgViewer`
    (`.svg` Görsel/Kaynak sekmeleri), `NotebookViewer` (`.ipynb` Markdown/Kod
    hücreleri), `LogViewer` (`.log` seviye renklendirme ve filtre) ve
    `DiffViewer` (`.diff`/`.patch` ekleme/silme/hunk renklendirme).
  - `TextViewer` içine `.json` ve `.xml` dosyaları için katlanabilir ağaç
    görünümü (`Kaynak` / `Ağaç görünümü` geçişi) eklendi.
- Kapsam matrisi: `scripts/coverage-report.ts` (`npm run coverage:report`) ile
  383 referans uzantı görüntüleyici kayıt defterine karşı tarandı ve sonuçlar
  [`docs/FORMAT_COVERAGE.md`](docs/FORMAT_COVERAGE.md)
  dosyasına yazıldı (başlangıç: `Tam: 162, Kısmi: 56, Sadece Analiz: 165`; kapsam
  genişletme sonrası: **`Tam: 250, Kısmi: 78, Sadece Analiz: 55`**).
- Kapsam boşluklarının doldurulması:
  - En yaygın "Sadece Analiz" uzantıları için saf JS `NetpbmViewer` (`.pbm`,
    `.pgm`, `.ppm`), `MboxViewer` (`.mbox`), genişletilmiş `TextViewer`
    (+62 kod/konfigürasyon/yapı uzantısı), `ArchiveViewer` (`.gz`, `.bz2`,
    `.tbz2`, `.xz`, `.txz`, `.zst`, `.lz4`, `.arj`, `.lzh`, `.msix`, `.appx`),
    `ImageViewer` (`.jpe`, `.jfif`, `.cur`, `.psb`, `.nrw`, `.srf`, `.sr2`,
    `.wbmp`), `MediaViewer` (`.m4v`, `.oga`, `.ogv`, `.aif`, `.3g2`, `.vob`,
    `.asf`), `OfficeViewer` (`.docm`, `.dotx`, `.pptm`, `.xlsb`, `.dot`, `.xlt`,
    `.pps`, `.odg`), `DatabaseViewer` (`.gpkg`, `.mbtiles`), `EbookViewer`
    (`.azw`), `ScientificViewer` (`.fts`, `.dicom`), `SubtitleViewer`
    (`.ssa`, `.sub`), `PlaylistViewer` (`.xspf`), `CertificateViewer` (`.der`)
    ve `ExecutableViewer` (`.war`) eklendi.
- Bilinen boşluklar & Sürüm 1.0 hazırlığı:
  - Açık lisanslı `libheif` örnek `.heic` (`test-fixtures/sample.heic`, `718.114`
    bayt, `LGPL-3.0-or-later`) ile ImageMagick gerçek HEIC -> PNG dekodlama
    birim testi eklendi ve geçti.
  - `ComponentManager` indirme motoruna HTTP `Range` (`206 Partial Content`, `416`
    sıfırlama, kalıcı `.part` tamponu, akış SHA-256 doğrulama) devam ettirme
    desteği eklendi ve yerel loopback birim testiyle doğrulandı.
  - Uygulama `OpenAnyFile` v1.0.0 (`io.openanyfile.app`,
    `src/shared/appMetadata.ts`) adına taşındı; `AboutModal` ile uygulama içi
    sürüm + `THIRD_PARTY_LICENSES.md` görünümü eklendi; `README.md` yeniden
    yazıldı.
  - Electron pencere güvenliği sertleştirildi (`sandbox: true`,
    `contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true`,
    `setWindowOpenHandler -> deny`), `monaco-editor` içindeki iç içe `dompurify`
    açığı `overrides` ile giderilerek `npm audit --omit=dev` **0 açık** düzeye
    indirildi; `security.test.ts` ve 50 senaryolu `robustness.test.ts` eklendi.
  - Sürüm `1.0.0` NSIS (`dist/openanyfile-1.0.0-setup.exe`, `161,06 MiB` /
    `168.881.395` bayt) ve Portable (`dist/openanyfile-1.0.0-portable.exe`,
    `143,98 MiB` / `150.976.784` bayt) dağıtım paketleri üretildi;
    `dist/SHA256SUMS.txt` doğrulama özetleri çıkarıldı, NSIS sessiz kurulum ->
    `OpenAnyFile.exe` çalıştırma (pencere açılışı doğrulamalı) -> kapatma ->
    sessiz kaldırma yaşam döngüsü geçti.
  - Gerçek LibreOffice dönüştürme doğrulaması (`RUN_REAL_LO_E2E=1`): Kalıcı
    `OpenAnyFile-Components` dizinindeki `LibreOffice 26.2.7.3` (`soffice.exe`,
    makro kapalı izole profil, 5 dk zaman aşımı) ile Türkçe karakterli
    `.docx` (`22.620` bayt PDF) ve `.doc` (`23.401` bayt PDF) dosyaları PDF'e
    dönüştürülüp `PdfViewer` içinde görüntülendi ve `pdfjs-dist` metin
    katmanından `"Şeker ğümüş ışık İSTANBUL"` (`ş`, `ğ`, `ı`, `İ`) çıkarılarak
    doğrulandı (`41/41` E2E testi tam geçti).
  - Sürüm dağıtım notları ve belgeler: [`CHANGELOG.md`](CHANGELOG.md)
    (`1.0.0`), [`README.md`](README.md)
    (elle güncelleme, kod imzalama/SmartScreen ve lisans seçilmedi notu) güncellendi;
    `electron-builder.yml` içindeki örnek `publish` URL'si kaldırıldı.
  - Ek format eklentileri (`CHM`, `DjVu`, `MDB/ACCDB`, `PST/OST`, `Blend`, `STEP/IGES/BREP 3B`):
    - **`.chm`**: `7zip-bin` içindeki `7za.exe` CHM desteklemediğinden `chmlib-ts` (`0.3.0`, `LGPL-2.1`) ile ana süreç (`src/main/chm.ts`, zip bomb ve path traversal korumalı) ve `DOMPurify` + `sandbox=""` + `default-src 'none'` `ChmViewer` eklendi.
    - **`.djvu`/`.djv`**: `djvu-rs` (`0.46.0`, `MIT`) yerel Vite WASM + `DjvuViewer` sayfa gezinme/yakınlaştırma eklendi (`script-src 'self' 'wasm-unsafe-eval'`).
    - **`.mdb`/`.accdb`**: `mdb-reader` (`3.2.2`, `MIT`) ile `src/main/database.ts` üzerinden salt okunur tablo ve sayfalı satır desteği mevcut `DatabaseViewer` akışına bağlandı (şifreli veritabanlar için net Türkçe hata + Hex fallback).
    - **`.pst`/`.ost`**: `pst-extractor` (`1.12.0`, `MIT`, `45,8 MiB` `example/` dizini paketten hariç tutularak) ile klasör ağacı, ileti listesi, ek bilgisi ve `DOMPurify` + `<iframe sandbox="">` önizlemeli `PstViewer` eklendi.
    - **`.blend`**: `fzstd` (`0.1.1`, `MIT`) + `zlib` sıkıştırma desteğiyle `BlendViewer` (sürüm, `32/64-bit` işaretçi, gömülü `TEST` küçük resmi PNG ve `ID`/`SDNA` blok listesi; tam 3B sahne çizimi olmadığını açıkça belirtir).
    - **`STEP`/`IGES`/`BREP` 3B ağ önizlemesi**: `occt-import-js` (`0.0.23`, `LGPL-2.1`) ana süreç `src/main/cadMesh.ts` üzerinden lazy B-Rep üçgenleştirme yaparak `StepMeshPreview.tsx` (`Three.js` + `OrbitControls`, tel kafes/kamera sıfırlama) ile `CadViewer` içine eklendi (`test-fixtures/sample.step` açık lisanslı test dosyası eklendi).
    - **Doğrulama & dağıtım**: `docs/FORMAT_COVERAGE.md` yeniden üretildi (`Tam: 259`, `Kısmi: 76`, `Sadece Analiz: 48`); `robustness.test.ts` **58 senaryoya** çıkarıldı; `vitest` (`50` dosya, `226 passed`, `1` pre-existing skipped) ve `RUN_REAL_LO_E2E=1` Playwright (`43/43` geçti) doğrulandı.
  - Lisans denetimi, MIT lisansı, depo hijyeni ve elle güncelleme denetimi:
    - Kök [`LICENSE`](LICENSE) (`MIT`, `Copyright (c) 2026 alika`), `package.json` `"license": "MIT"`, `SECURITY.md`, `CONTRIBUTING.md`, `.github/ISSUE_TEMPLATE/{bug_report,format_request}.yml` eklendi; `docs/THIRD_PARTY_LICENSES.md` (`204` üretim paketi + `ffmpeg`/`ffprobe` GPLv3 ikilileri, copyleft metinler, resmi kaynak bağlantıları ve MIT vs GPLv3 uyumluluk raporu) ve `README.md` güncellendi.
    - LGPL-2.1 `chmlib-ts` ve `occt-import-js/dist` `asarUnpack` ile ayrı değiştirilebilir modüllere alındı (`src/main/chm.ts` harici dinamik `import`), tüm lisans metinleri (`LICENSE` + `licenses/*`) `dist/win-unpacked/resources/` içine paketlendi.
    - Çalışma ağacındaki yerel kişisel yollar temizlendi, `privacy.test.ts` eklendi (`git` geçmişindeki 6 eski commit raporda belirtildi; `enron.pst` repoya alınmadı ve nedeni `test-fixtures/README.md`'ye yazıldı). Sentetik Jet4 `.mdb` (`Items` tablosu, 2 satır + arama) mutlu yol testi `newFormats.test.ts`'e eklendi.
    - `AboutModal` içine varsayılanı yapılandırılmamış elle **"Güncellemeleri denetle"** düğmesi (`src/main/updateCheck.ts`, `SettingsModal` bilgi notu, `appMetadata.ts` placeholder, `api.github.com` izin listesi, 10 sn zaman aşımı, 256 KiB yanıt limiti, SemVer karşılaştırması, 500 karakter sürüm notu, `shell.openExternal` alan adı kilidi) ve `updateCheck.test.ts` + E2E testi eklendi.
    - `openanyfile-1.0.0-setup.exe` (**164,00 MiB** / `171.968.050` bayt) ve `openanyfile-1.0.0-portable.exe` (**146,51 MiB** / `153.631.725` bayt) üretildi, `dist/SHA256SUMS.txt` güncellendi (`ecc3c0de...` / `44873e34...`) ve kurulum içi `LICENSE`/`licenses/*`/`chmlib-ts`/`occt-import-js` + NSIS sessiz kurulum/açılış/kaldırma döngüsü doğrulandı.

  - Geçmiş temizliği, **Opnexa Viewer** yeniden adlandırması, isteğe bağlı LGPL FFmpeg ve çok platformlu hazırlık:
    - `backup-before-rewrite` dalı ve repo dışı `../backup.bundle` (`1.443.162` bayt) yedekleri alındıktan sonra `git-filter-repo` (`2.47.0`) ile `master` dalındaki tüm 20 commit'te kişisel yollar (`<PROJECT_DIR>`, `<USER_HOME>`, `<TEMP>`), gerçek ad varyantları ve commit yazar adları (`alika <Ali8183@users.noreply.github.com>`) temizlendi; `privacy.test.ts` Unix kullanıcı yolları, bulut klasörleri ve kişisel ad kalıplarını yakalayacak şekilde genişletildi.
    - Ürün kimliği [`src/shared/appMetadata.ts`](src/shared/appMetadata.ts) üzerinden `Opnexa Viewer` (`opnexa-viewer`, `io.github.ali8183.opnexaviewer`, `OpnexaViewer`, `githubOwner: 'Ali8183'`, `githubRepo: 'Opnexa-Viewer'`) olarak birleştirildi; `LICENSE` ve `package.json` `author` alanı `alika` yapıldı; `README.md` marka/ilk çalıştırma/platform matrisi eklendi.
    - `ffmpeg-static` ve `ffprobe-static` (GPLv3) kaldırılarak `BtbN/FFmpeg-Builds` `autobuild-2026-12-06-12-40` **LGPL (`8.1.4`)** isteğe bağlı bileşeni eklendi (`win32-x64` shared `.zip`, `81.596.952` bayt, SHA-256 `ad928fad...`; `linux-x64` static `.tar.xz`, `56.603.036` bayt, SHA-256 `9740b386...`); `src/main/convert/service.ts` MP4 video kodlayıcısı `libopenh264` ile güncellendi, `MediaViewer` ve `ImageViewer` (`tif`/`tiff`/`psd`/`exr` ImageMagick öncelikli, yoksa FFmpeg veya Hex istemi) bileşen istemine bağlandı. `RUN_REAL_FFMPEG_E2E=1` ile gerçek internet indirmesi + `.avi` / `.flv` dönüştürme doğrulandı.
    - Çok platformlu hazırlık: `ComponentManager` platform/mimari (`win32-x64`, `darwin-arm64`, `darwin-x64`, `linux-x64`) duyarlı hale getirildi (doğrulanmamış platformlarda `"yapılandırılmadı"` + Hex fallback), `exiftool-vendored` (`.exe`/`.pl`) ve `7zip-bin` platform başına paketlendi, `safeOpen.ts` macOS/Linux uzantılarını (`.app`, `.command`, `.pkg`, `.dmg`, `.sh`, `.desktop`, `.AppImage`, `.run`) engelledi, macOS `open-file` ve menü çubuğu eklendi.
    - `.github/workflows/ci.yml` ve `.github/workflows/release.yml` (sadece `release` job'unda `contents: write`, sabitlenmiş action sürümleri, secrets gerektirmez, draft release + `SHA256SUMS.txt`) eklendi ve `js-yaml` ile doğrulandı.
    - Windows paketleri: `opnexa-viewer-1.0.0-win-x64-setup.exe` (**127,40 MiB** / `133.589.428` bayt, önceki `164,00 MiB`'ye göre **-36,60 MiB / -%22,3**) ve `opnexa-viewer-1.0.0-win-x64-portable.exe` (**114,32 MiB** / `119.870.528` bayt, önceki `146,51 MiB`'ye göre **-32,19 MiB / -%22,0**) üretildi (`dist/SHA256SUMS.txt` güncellendi; NSIS kurulum/açılış/kaldırma ve `44/44` E2E geçti).
  - Çok platformlu CI doğrulaması: `windows-latest`, `macos-latest` ve `ubuntu-latest` üzerinde `typecheck`, `lint`, `236` birim testi ve Electron E2E testleri yeşil (`ensureExecutablePermission` ile `7za` POSIX yürütme biti düzeltmesi, platforma duyarlı `npm run dev` E2E ve macOS WebGL arka uç seçimi ile).
  - Kapsamlı Biçim Matrisi ve Uygulama Geneli Denetim:
    - Kurulu paketli `OpnexaViewer.exe` üzerinde **342** matris kaydı (**318** üretilebilir format + `39/39` görüntüleyici eklentisi) ve bozuk/kesik dosya fallback doğrulaması tamamlandı ([`docs/FORMAT_TEST_REPORT.md`](docs/FORMAT_TEST_REPORT.md)); arşiv, GIS, CAD, 3B model, görsel, medya, bilimsel, takvim, plist ve altyazı yönlendirme/eklenti düzeltmeleri uygulandı.
    - Uygulama geneli denetim ([`docs/APP_AUDIT.md`](docs/APP_AUDIT.md)) tamamlandı: `1 GB` binary `Strings` V8 `ConsString` OOM çökmesi (`src/main/analysis.ts`) sabit `Buffer` taramasıyla giderildi (`470 ms`); paketli uygulamada `devTools: !app.isPackaged`, `--remote-debugging-port`/`--inspect`/`--inspect-brk` engeli ve `F12`/`Ctrl+Shift+I` koruması (`src/main/index.ts`, `src/main/security.test.ts`) eklendi; gerçek `api.github.com` 404 yanıtı için `'no-published-release'` kullanıcı dostu mesajı (`src/main/updateCheck.ts`, `AboutModal.tsx`, `i18n.ts`), HTML sandbox `style` sertleştirmesi (`richTextUtils.ts`, `LegacyFormatView.tsx`) ve `200%` DPI modal/kopyala düğmesi düzen düzeltmeleri (`main.css`) yapıldı.
    - Çoklu işletim sistemi paket kurulum/çalıştırma duman testleri için [`.github/workflows/smoke.yml`](.github/workflows/smoke.yml) (`windows-latest` NSIS/Portable, `ubuntu-latest` AppImage/Xvfb, `macos-latest` DMG) eklendi ve yerel Windows akışında doğrulandı.
  - Evrensel Kayıpsız / İçerik Koruyan Dosya Dönüştürme Sistemi (`src/main/exporter/`):
    - Modüler dönüştürücü eklenti mimarisi kuruldu (`imageExporter`, `mediaExporter`, `documentExporter`, `dataExporter`, `databaseExporter`, `gisExporter`, `archiveExporter`, `miscExporter` ve `registry.ts`); tüm çıktılar `atomicConvertToFile` ve `verifyConvertedOutput` ile geçici dosyaya yazılıp boşluk/magic-byte doğrulamasından sonra atomik taşınır ve kaynak dosyanın üzerine doğrudan yazma reddedilir.
    - Görsel (`png`/`jpg`/`webp`/`bmp`/`tiff`/`gif`/`ico`/`avif`/`tga`/`ppm` <-> birbirleri ve `pdf`), medya (LGPL `ffmpeg` ile `mp4`/`webm`/`mkv`/`mov`/`avi`/`gif`/`mp3`/`wav`/`flac`/`ogg`/`opus`/`m4a`/`aiff` + `AbortSignal` iptal & ilerleme), belge/tablo (`xlsx`/`ods`/`csv`/`tsv`/`json`/`jsonl`/`html`/`txt`/`pdf`, `docx`/`rtf`/`pptx`/`md`/`html` -> `pdf`/`txt`/`md`/`html`, `pdf -> txt/md`, Ghostscript `-dSAFER` ve LibreOffice), yapılandırılmış veri (`json`/`yaml`/`xml`/`toml`/`ini`/`jsonl`/`ipynb`), arşiv (`zip`/`tar`/`tar.gz`/`7z` zip-bomb ve yol atlama korumalı), veritabanı (`sqlite`/`parquet`/`mdb` -> `xlsx`/`json`/`csv`/`tsv`/`sql`), GIS (`geojson`/`kml`/`gpx`/`csv`/`xlsx`), e-kitap/altyazı/çalma listesi/PIM/3B/CAD ve tüm bilinmeyen/ikili dosyalar için evrensel `zip`/`tar.gz`/`7z`/`hex.txt`/`base64.txt` dönüştürmeleri eklendi.
    - `src/main/office/parser.ts` içindeki CSV/TSV okuyucu `decodeText` UTF-8 çözümlemesiyle güncellenerek Excel/CSV Türkçe karakter bozulması (`mojibake`) giderildi.
    - Ana süreç IPC (`export:getTargets`, `export:pickDestination`, `export:convert`, `export:cancel`, `export:progress`), `ConvertModal` (`Dönüştür…` düğmesi, `Ctrl+Shift+S` kısayolu, hedef arama, kayıpsız/motor rozetleri, `"Yeni Sekmede Aç"`, `"Klasörde Göster"`), birim geri dönüş testleri (`src/main/exporter/exporter.test.ts`) ve Playwright Electron E2E testi (`e2e/viewers.spec.ts`) eklendi.
  - Çoklu Biçimli Uygulama İçi Dosya Düzenleme Sistemi (`src/main/editor/fileWriter.ts`):
    - Tüm görüntüleyicilerde varsayılan salt okunurluk korunarak açık seçmeli düzenleme modu (`Düzenle`), atomik geçici-dosya yazma ve `rename` akışı (`atomicWriteTextFile`, `atomicWriteBinaryFile`, `saveWorkbookFile`, `patchBinaryBytes`), `64 MiB` yazma sınırı ve yalnız yetkili yolları kabul eden IPC kanalları (`edit:pickSaveAsPath`, `edit:saveText`, `edit:saveBinary`, `edit:saveWorkbook`, `edit:patchHex`) eklendi.
    - Sekme düzeyinde `dirty` bayrağı, kirli sekmelerin bellek boşaltımından muaf tutulması (`evictInactiveTabContents`), sekme `●` göstergesi, bilgi çubuğu rozeti, `Ctrl+S` kısayolu ve `"Kaydetmeden Kapat"` onay penceresi eklendi.
    - `TextViewer` (Monaco düzenleme + JSON/XML canlı sözdizimi denetimi), `MarkdownViewer` (bölünmüş düzenleyici + canlı `DOMPurify` önizleme), `HtmlPreviewViewer` (bölünmüş düzenleyici + `<iframe sandbox="">`), `SvgViewer`, `NotebookViewer` (hücre düzenleme/ekleme/sıralama/silme), `OfficeViewer` (`XLSX`/`ODS`/`CSV`/`TSV` satır içi hücre düzenleme + satır/sütun ekleme), `ImageViewer` (`PNG`/`JPG`/`WebP`/`BMP` 90° döndürme/çevirme/filtre/boyutlandırma + canlı önizleme) ve `HexAnalysisView` (1 KB sayfalı etkileşimli bayt yamalama ızgarası) eklendi.
    - `src/main/editor/fileWriter.test.ts`, `tabs.test.ts` kirli sekme testi, `TextViewer.test.tsx` düzenleme modu testi ve tüm biçimleri kapsayan Electron E2E düzenleme testi (`e2e/viewers.spec.ts`) doğrulandı.

## Sırada

- macOS (`darwin-arm64`/`darwin-x64`) ve Linux (`linux-x64`) dağıtım paketlerinin (`dmg`/`zip`/`AppImage`/`deb`) GitHub Release iş akışıyla üretilip doğrulanması.
- macOS (`darwin-arm64`/`darwin-x64`) ile Linux (`linux-x64`) için ImageMagick, Ghostscript ve LibreOffice isteğe bağlı bileşen URL/SHA-256 doğrulamalarının tamamlanması.
- Disk imajları dışındaki ham imaj dosya sistemi içerik ağaçları (yalnız 7-Zip'in desteklemediği özel FS ayrıştırması).
- DWG vektör geometrisi, `.blend` tam 3B sahne oluşturma veya DRM'siz e-kitap dışındaki Calibre (`ebook-convert`) dönüşümleri için isteğe bağlı harici bileşen değerlendirmesi.
- Şifreli `.accdb` (Access Crypto API) veya karmaşık sıkıştırılmış/parçalı DICOM piksel dekoder desteği.
- Ek performans iyileştirmeleri ve isteğe bağlı kod imzalama.

## Bilinen sorunlar

- ImageMagick, Ghostscript ve LibreOffice yalnızca `win32-x64` için, FFmpeg (LGPL) ise `win32-x64` ve `linux-x64` için yapılandırılmıştır; `darwin-arm64` / `darwin-x64` üzerinde tüm isteğe bağlı bileşenler ve Linux'ta FFmpeg dışındakiler `"yapılandırılmadı"` durumu döndürür (yerel oynatma, dahili parser'lar ve Hex görünümü çalışmaya devam eder).
- Üretilen kurulum ve taşınabilir ikililer kod imzalama / Apple notarization olmadan oluşturulduğundan ilk açılışta Windows SmartScreen, macOS Gatekeeper veya Linux `chmod +x` gerekebilir.
- LibreOffice 26.2.7.3 (`373.121.024` bayt) ve FFmpeg LGPL (`81.596.952` bayt) gerçek ağ kurulumlarında indirme hızı ağ koşullarına göre değişebilir (`ComponentManager` 30 sn yanıt zaman aşımında otomatik `Range` devam ettirme kullanır).
- `pages`, `key`, `numbers`, `pub`, `wps` ve bazı Visio/Publisher içeriklerinin
  LibreOffice ile dönüştürülebilmesi belgedeki dosya özelliklerine bağlıdır;
  başarısız dönüşümlerde hata ve Hex fallback'i korunur.
- ImageMagick 7.1.2-36 portable Windows x64 derlemesinde `TGA -> PNG` ve açık
  lisanslı `test-fixtures/sample.heic` (`libheif`, LGPL-3.0) ile `HEIC -> PNG`
  dekodlama doğrulandı; ancak portable derlemede sıfırdan test görseli üretmek
  için HEIC *kodlama* (encode) delegate'i yer almaz (`no encode delegate`).
  RAW dosyalarının tamamında gömülü JPEG önizlemesi bulunmaz; Ghostscript
  isteğe bağlı bileşeni ise ilk açılışta kullanıcı onayıyla indirilir.
- MOBI/AZW3/KF8 ve EPUB desteği DRM'siz içeriklerle sınırlıdır; DRM korumalı
  e-kitaplar güvenlik ve teknik kısıt nedeniyle açılmaz, açık uyarı gösterilir.
- Parola veya şifreleme korumalı dosyalar (parolalı PDF, şifreli ZIP/RAR/7z
  arşivleri, şifreli `.mdb`/`.accdb` veritabanları ve şifreli Office belgeleri)
  çözülemez; uygulama parola istemi yerine açıklayıcı hata mesajı ve Hex
  analiz görünümü sunar.
- Ses/video yerel oynatma desteği Electron/Chromium build'ine ve medya codec'ine
  bağlıdır; desteklenmeyen türlerde FFmpeg dönüştürmesi sunulur.
- HexViewer içinde dosya metin dizelerinin çıkarımı, entropi ve hash analizi
  eklendi; ancak `.exe`/`.elf` dışındaki sıkıştırılmış ikili içindeki sembollerin
  tam sembol çözümü (PDB/DWARF) kapsam dışıdır.
- DWG vektör geometrisi doğrudan çizilmez (yalnızca sürüm başlığı, gömülü
  küçük resim ve ExifTool metadata gösterilir); STEP/IGES/BREP 3B üçgenleştirme
  (`occt-import-js`) büyük/karmaşık B-Rep montajlarında dosya boyutu ve
  zaman aşımı sınırlarına tabidir. `.blend` dosyalarında tam 3B sahne değil
  başlık/küçük resim/blok yapısı ve şifresiz `.mdb`/`.accdb` veritabanlarında
  salt okunur tablolar gösterilir.
- Sıkıştırılmış veya çok-parçalı (encapsulated JPEG/JPEG2000) DICOM piksel
  verileri henüz dekode edilmez; yalnızca sıkıştırılmamış 8/16-bit piksel
  verisi çizilir.
- `.msg` dosyaları için tam MAPI ikili ayrıştırıcı yerine OLE2 konteynerinden
  çıkarılan UTF-16LE metin blokları gösterilir; Python Pickle (`.pkl`/`.pickle`)
  ve object dtype `.npy` dizileri güvenlik nedeniyle yüklenmez.
