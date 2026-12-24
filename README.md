# Opnexa Viewer

Open local files offline in a read-only desktop viewer for Windows, macOS and Linux. Inspect a STEP model, browse a SQLite table or open an unfamiliar format in the hex viewer.

![Opnexa Viewer](https://raw.githubusercontent.com/Ali8183/Ali8183/main/assets/opnexa.gif)

*Screens from the project’s desktop test suite.*

### Run from source

Use Node.js 22 and npm. From the repository root, install the locked dependencies and start the Electron development app.

```sh
npm ci
npm run dev
```

Drag a local JSON file into the window, then compare the text and analysis tabs. Run `npm test` to check the unit suite. Some formats require optional external components. See [format coverage](docs/FORMAT_COVERAGE.md) for limitations.

## Türkçe

Her tür dosyayı güvenli, çevrimdışı ve salt okunur biçimde inceleyebilen çok platformlu (Windows, macOS, Linux) Electron dosya görüntüleyici ve ikili analiz aracı. Uygulama adı, paket kimliği (`io.github.ali8183.opnexaviewer`), sürüm ve depo bilgileri tek bir merkezî sabitten ([`src/shared/appMetadata.ts`](src/shared/appMetadata.ts)) gelir.

> **Önemli Not:** **Opnexa adı için marka araması kullanıcı tarafından yapılmalı.** Bu belgedeki bilgiler teknik belgeleme amaçlıdır; **hukuki tavsiye içermez ve herhangi bir garanti verilmez**.

## Özellikler ve Format Kategorileri

Toplam **383** referans uzantı üzerindeki ayrıntılı kapsam matrisi için [**`docs/FORMAT_COVERAGE.md`**](docs/FORMAT_COVERAGE.md) belgesine bakın (**Tam: 259**, **Kısmi: 76**, **Sadece Analiz: 48**).

- **Metin, Kod & Yapılandırma**: Monaco Editor (`UTF-8`, `UTF-16`, `Windows-1254`), `.md` (DOMPurify temizlemeli önizleme + kaynak geçişi), `.html`/`.htm` (korumalı sandbox önizleme), `.ipynb` (Jupyter hücreleri), `.log` (seviye filtreleme), `.diff`/`.patch`, `.json`/`.xml` (katlanabilir ağaç görünümü), `.env`/`.conf`/`.scss`/`.graphql`/`.proto`/`.tf` vb.
- **Belgeler, Yardım & E-Kitap**: `PDF.js` ile yerli PDF, `Mammoth` ile `.docx`/`.docm`/`.dotx`, `SheetJS CE 0.20.3` ile `.xlsx`/`.xlsm`/`.xlsb`/`.xls`/`.xlt`/`.ods`/`.csv`/`.tsv`, `.pptx`/`.pptm` slayt ve konuşmacı notu, hafif `.rtf` metin çıkarımı; eski `.doc`/`.ppt`/`.odt`/`.odp`/`.odg` için isteğe bağlı LibreOffice bileşeni; `ChmViewer` (`chmlib-ts`, sandbox `.chm`), `DjvuViewer` (yerel `djvu-rs` WASM `.djvu`/`.djv`), `EbookViewer` (`epub`, `mobi`, `azw`, `azw3`, `kf8` DRM algılamalı, `fb2`, `cbz`, `cbr`); `FontViewer` (`ttf`, `otf`, `woff`, `woff2`).
- **Görseller, Vektör & RAW**: `PNG`, `JPEG/JPE/JFIF`, `GIF`, `WebP`, `BMP`, `ICO/CUR`, `AVIF`, saf JS `Netpbm` (`.pbm`/`.pgm`/`.ppm`), sekmeli `SvgViewer` (Görsel + Kaynak), gömülü EXIF RAW önizlemesi; `HEIC`, `TIFF`, `TGA`, `PSD`, `EXR`, `CR2/CR3/NEF/NRW/ARW/DNG/ORF/RW2` vb. için isteğe bağlı ImageMagick; `EPS`/`PS`/`AI` için isteğe bağlı Ghostscript (`-dSAFER`).
- **Ses & Video**: Güvenli `app-file://` akış protokolü, desteklenmeyen kodekler ve FFprobe akış bilgisi için isteğe bağlı **FFmpeg (LGPL)** bileşeni.
- **Arşivler & Disk İmajları**: Çıkarma yapmadan içerik listeleme (`zip`, `tar`, `tgz`, `gz`, `bz2`, `xz`, `zst`, `lz4`, `7z`, `rar`, `msix`, `appx`, `iso` vb.; kısmi başlık inceleme: `img`, `vhd`, `vhdx`, `vmdk`, `vdi`, `qcow2`, `dmg`, `cab`, `deb`, `rpm`).
- **3B Modeller & CAD**: `Three.js` ile `.stl`, `.obj`, `.gltf`, `.glb`, `.ply`, `.fbx`, `.3mf`, `.dae`; 2B katmanlı `.dxf` çizimi; `occt-import-js` (ana süreç) + `Three.js` ile `.step`/`.stp`/`.iges`/`.igs`/`.brep` 3B ağ önizleme; `.blend` başlık, gzip/zstd desteği, gömülü `TEST` küçük resmi ve blok yapısı; `.dwg` sürüm/metadata/küçük resim.
- **Veritabanı, Posta, GIS & Bilimsel**: Salt okunur `SQLite` (`.db`, `.db3`, `.sqlite`, `.gpkg`, `.mbtiles`), `Parquet`, Microsoft Access (`.mdb`/`.accdb`, şifresiz tablolar salt okunur), Outlook `.pst`/`.ost` klasör/ileti önizleme (`PstViewer`), `.eml`/`.msg`/`.mbox`, `GeoJSON`/`KML`/`KMZ`/`GPX`/`Shapefile`, `HDF5`, `NetCDF`, `FITS`, `DICOM` (PHI alanları maskeli), `NumPy` (`.npy`/`.npz`), `MATLAB` (`.mat`), `Pickle` (güvenlik engelli şema uyarısı).
- **Çalıştırılabilir & Evrensel Hex Analizi**: `PE`, `ELF`, `Mach-O`, `.class`, `.jar`, `.war`, `.apk`, `.dex`, `.wasm` başlık/bölüm/entropi/import analizi (dosya asla çalıştırılmaz); bilinmeyen veya bozuk her dosya için akışlı `Hex | Strings | Entropi | Bilgi (MD5/SHA-1/SHA-256)` görünümü.

## Kurulum ve İlk Çalıştırma

### Windows
- **Kurulum Paketi**: `opnexa-viewer-<sürüm>-win-x64-setup.exe` (NSIS, kurulum klasörü seçilebilir). Sağ tık **"Birlikte Aç"** menüsü kurulum sihirbazında **isteğe bağlı** onay kutusu olarak sunulur (varsayılan kapalıdır, mevcut dosya varsayılanlarını değiştirmez).
- **Taşınabilir Sürüm**: `opnexa-viewer-<sürüm>-win-x64-portable.exe`.
- **Windows SmartScreen**: İmzalanmamış dağıtımlarda SmartScreen uyarısı çıkarsa **Ek bilgi → Yine de çalıştır** adımını izleyin (öncesinde `SHA256SUMS.txt` doğrulaması yapın).

### macOS (`darwin-arm64` / `darwin-x64`)
- **Paketler**: `opnexa-viewer-<sürüm>-mac-<arch>.dmg` ve `.zip` (imzasız/notarized değildir).
- **İlk Açılış (Gatekeeper)**: Uygulamayı ilk kez açarken simgeye **sağ tık → Aç** yapın veya engellendiyse **Sistem Ayarları → Gizlilik ve Güvenlik → "Yine de aç"** seçeneğini kullanın.

### Linux (`linux-x64`)
- **Paketler**: `opnexa-viewer-<sürüm>-linux-x64.AppImage` ve `.deb`.
- **AppImage İlk Çalıştırma**: İndirdikten sonra çalıştırma izni verin:
  ```bash
  chmod +x opnexa-viewer-<sürüm>-linux-x64.AppImage
  ./opnexa-viewer-<sürüm>-linux-x64.AppImage
  ```

## Desteklenen Platformlar ve Bileşen Matrisi

| Bileşen / Araç | Windows (`win32-x64`) | macOS (`arm64` / `x64`) | Linux (`linux-x64`) |
| --- | --- | --- | --- |
| Çekirdek Viewer'lar (Metin, PDF, Office JS, DXF/STEP, DB, GIS, E-Kitap, Hex vb.) | Kurulu / Gömülü | Kurulu / Gömülü | Kurulu / Gömülü |
| **7-Zip (`7zip-bin`)** | Gömülü (`7za.exe`) | Gömülü (`7za`) | Gömülü (`7za`) |
| **ExifTool (`exiftool-vendored`)** | Gömülü (`.exe`) | Gömülü (`.pl`) | Gömülü (`.pl`) |
| **FFmpeg / FFprobe (BtbN LGPL)** | İsteğe bağlı (~77,8 MiB, SHA-256) | `yapılandırılmadı` (yerel oynatma + Hex çalışır) | İsteğe bağlı (~54,0 MiB, SHA-256) |
| **ImageMagick Portable** | İsteğe bağlı (~11,6 MiB, SHA-256) | `yapılandırılmadı` (Hex / gömülü RAW çalışır) | `yapılandırılmadı` (Hex / gömülü RAW çalışır) |
| **Ghostscript (`-dSAFER`)** | İsteğe bağlı (~62,1 MiB, SHA-256) | `yapılandırılmadı` (Hex görünümü çalışır) | `yapılandırılmadı` (Hex görünümü çalışır) |
| **LibreOffice (`.doc`/`.ppt` vb.)** | İsteğe bağlı (~355,8 MiB, SHA-256) | `yapılandırılmadı` (Hex görünümü çalışır) | `yapılandırılmadı` (Hex görünümü çalışır) |

> **Not**: Bir bileşenin `"yapılandırılmadı"` olduğu platformlarda uygulama çökmez; kullanıcıya platform durumu bildirilir ve **Hex olarak aç** seçeneği sunulur.

## Geliştirme Komutları

```bash
npm install
npm run dev              # Geliştirme sunucusu (ELECTRON_RUN_AS_NODE temizlenerek)
npm run typecheck        # Node + Web TypeScript denetimi
npm run lint             # ESLint denetimi
npm test                 # Vitest birim ve dayanıklılık testleri
npm run test:e2e         # Derleme + Playwright Electron E2E testleri
npm run coverage:report  # docs/FORMAT_COVERAGE.md matrisini günceller
npm run build            # Üretim derlemesi
npm run build:win        # Windows NSIS ve taşınabilir paketleri üretir
npm run build:mac        # macOS DMG ve ZIP paketlerini üretir (imzasız)
npm run build:linux      # Linux AppImage ve DEB paketlerini üretir
```

## Mimari Özeti

Ayrıntılar [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) içindedir:
- Her format ailesi [`src/renderer/src/viewers/`](src/renderer/src/viewers) altında bağımsız bir eklenti olarak tanımlanır ve puan tabanlı kayıt defterinden (`registry.ts`) seçilir.
- Tüm dosya I/O, magic-bytes tespiti, metadata okuma (ExifTool) ve dönüştürme araçları (`execFile`) ana süreçte (`src/main/`) çalışır; renderer ile iletişim yalnızca `contextBridge` IPC üzerinden gerçekleşir.
- Çöken veya ayrıştırılamayan dosyalar otomatik olarak güvenli `Analiz (HexViewer)` görünümüne düşer.

## Güvenlik İlkeleri ve Ağ Politikası

- **Asla çalıştırmaz**: `.exe`, `.dll`, `.elf`, `.bat`, `.ps1`, `.vbs`, `.wasm`, `.pkl` veya makrolu/kötü amaçlı dosyalar yalnızca pasif byte/başlık ayrıştırmayla okunur; varsayılan uygulamayla açmada çalıştırılabilir/betik engel listesi uygulanır.
- **Sandbox & İzolasyon**: Ana pencere `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true`, açılır pencere engelleme (`setWindowOpenHandler -> deny`) ve uzak bağlantı yasaklayan katı CSP (`default-src 'self'; script-src 'self' 'wasm-unsafe-eval'`, `'unsafe-eval'` yok) ile çalışır.
- **İçerik Temizleme**: Markdown, HTML, CHM, PST/EML ve EPUB içerikleri `DOMPurify` + `sandbox=""` iframe + `default-src 'none'` CSP altında gösterilir; uzak içerik yüklenmez.
- **Araç Güvenliği**: ImageMagick kısıtlayıcı `policy.xml` ile (`MVG/MSL/URL/HTTPS` kapalı), Ghostscript zorunlu `-dSAFER` bayrağıyla (`-dNOSAFER` reddedilerek) ve `SQLite` yalnızca `query_only = ON; trusted_schema = OFF` modunda çalışır.
- **Sıfır Arka Plan Ağ İsteği İstisnaları**: Uygulama hiçbir dosya içeriğini veya telemetriyi internete göndermez ve arka planda otomatik ağ isteği başlatmaz. Ağ erişiminin tek iki istisnası şunlardır:
  1. Kullanıcının **Bileşenler** panelinde açıkça onayladığı isteğe bağlı bileşen indirmeleri (FFmpeg LGPL, ImageMagick, Ghostscript, LibreOffice — HTTPS alan adı doğrulamalı ve SHA-256 kontrollü),
  2. Kullanıcının **Hakkında** penceresindeki **"Güncellemeleri denetle"** düğmesine manuel tıklaması (`api.github.com/repos/Ali8183/Opnexa-Viewer/releases/latest` adresine tek salt okunur `GET` isteği).

## İsteğe Bağlı Bileşenler (Windows x64 / Linux x64)

| Bileşen | Sürüm | Yaklaşık İndirme | Kaynak Doğrulama | Kapsadığı Formatlar |
| --- | --- | --- | --- | --- |
| **FFmpeg / FFprobe (LGPL)** | `8.1.4` | ~77,8 MiB (Win `.zip`) / ~54,0 MiB (Linux `.tar.xz`) | GitHub (`BtbN/FFmpeg-Builds`) + SHA-256 | Desteklenmeyen video/ses dönüşümü (`.avi`, `.flv`, `.wmv` vb.), FFprobe akış bilgisi, `TIFF`/`PSD` dönüştürme fallback |
| **ImageMagick Portable** | `7.1.2-36` | ~11,6 MiB (`.7z`, Win x64) | GitHub Release + SHA-256 | `HEIC`, `HEIF`, `PSD`, `PSB`, `TGA`, `TIFF`, `EXR`, `DDS`, kamera RAW |
| **Ghostscript** | `10.08.0` | ~62,1 MiB (`.exe` / `7z`, Win x64) | GitHub (`ArtifexSoftware`) + SHA-256 (`AGPL-3.0`) | `.eps`, `.ps`, PostScript `.ai` (`-dSAFER` zorunlu) |
| **LibreOffice** | `26.2.7.3` | ~355,8 MiB (`.msi`, Win x64) | Document Foundation Archive + SHA-256 | `.doc`, `.dot`, `.ppt`, `.pps`, `.odt`, `.odp`, `.odg`, tam sayfa `.rtf` |

## Bilinen Sınırlar

- `.dwg` dosyaları sürüm, metadata ve gömülü küçük resim analiziyle sınırlıdır; `.blend` başlık, `TEST` küçük resmi ve DNA/ID blok yapısını gösterir (tam 3B sahne çizimi yoktur).
- DRM şifreli `.mobi`/`.azw`/`.azw3`/`.kf8`, parola korumalı/şifreli `.mdb`/`.accdb` ve Python `.pkl`/`.pickle` dosyaları teknik/güvenlik nedenleriyle yüklenmez.
- Sıkıştırılmış (encapsulated JPEG/JPEG2000) çok-parçalı DICOM piksel verileri henüz dekode edilmez.
- `.evtx`, `.dmp`, `.pdb`, `.indd`, `.vsdx`, `.pcap`/`.pcapng` uzantıları `HexViewer` (`Hex | Strings | Entropi | Bilgi`) düzeyinde analiz edilir.

## Güncelleme Denetimi ve Elle Güncelleme

Opnexa Viewer **otomatik güncelleme denetimi yapmaz ve hiçbir şeyi otomatik indirip kurmaz**. İsterseniz **Hakkında** penceresindeki **"Güncellemeleri denetle"** düğmesiyle yalnızca `Ali8183/Opnexa-Viewer` GitHub Releases duyurusunu kontrol edip bağlantıya gidebilirsiniz:

1. Yeni sürüm yayınlandığında işletim sisteminize uygun paketi (ör. `opnexa-viewer-<sürüm>-win-x64-setup.exe`, `.dmg`, `.AppImage`) ve yanında paylaşılan `SHA256SUMS.txt` dosyasını edinin.
2. İndirdiğiniz dosyanın özetini doğrulayın (`Get-FileHash .\opnexa-viewer-<sürüm>-win-x64-setup.exe -Algorithm SHA256` veya Linux/macOS'ta `sha256sum`) ve `SHA256SUMS.txt` içindeki değerle karşılaştırın.
3. Doğrulama eşleştikten sonra yeni kurulum paketini çalıştırarak güncelleyin veya taşınabilir ikiliyi değiştirin. (Kullanıcı ayarlarınız ve `userData/components/` altında kurduğunuz isteğe bağlı bileşenler korunur.)

## Kod İmzalama

Dağıtım paketleri kod imzalama sertifikası ve Apple notarization olmadan üretilir; bu nedenle Windows SmartScreen, macOS Gatekeeper ve Linux AppImage ilk açılış adımları gerekebilir. Windows'ta kurumsal sertifika edinildiğinde `CSC_LINK` ve `CSC_KEY_PASSWORD` ortam değişkenleriyle `npm run build:win` üzerinden imzalı dağıtım üretilebilir (`signtool verify /pa /v dist\opnexa-viewer-1.0.0-win-x64-setup.exe`).

## Lisans

Bu projenin kendi kaynak kodu [**MIT Lisansı**](LICENSE) altında sunulmaktadır (`Copyright (c) 2026 alika`).

### Üçüncü taraf bileşenler kendi lisanslarına tabidir

Uygulama içinde veya isteğe bağlı indirmelerle gelen üçüncü taraf araçlar ve npm bağımlılıkları (ör. LGPL-2.1 `chmlib-ts`, `occt-import-js`, `7zip-bin`, çift lisanslı ExifTool, isteğe bağlı LGPL BtbN FFmpeg, AGPL-3.0 Ghostscript ve MPL-2.0 LibreOffice) kendi lisans koşullarına tabidir. Ayrıntılı paket/lisans tablosu ve copyleft uyumluluk notları için [`docs/THIRD_PARTY_LICENSES.md`](docs/THIRD_PARTY_LICENSES.md) belgesine, paket içindeki `resources/licenses/` dizinine ve uygulama içindeki **Hakkında** ekranına bakın.

> **Yasal Uyarı:** Bu proje ve beraberindeki belgeler hukuki tavsiye değildir; yazılım ve belgeler "olduğu gibi", açık veya zımni hiçbir garanti verilmeden sağlanır.
