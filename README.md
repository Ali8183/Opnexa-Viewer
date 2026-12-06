# OpenAnyFile (v1.0.0)

Her tür dosyayı güvenli, çevrimdışı ve salt okunur biçimde inceleyebilen Windows/masaüstü Electron dosya görüntüleyici ve ikili analiz aracı. Uygulama kimliği ve sürüm bilgileri merkezi olarak [`src/shared/appMetadata.ts`](src/shared/appMetadata.ts) içinde tanımlıdır.

## Özellikler ve Format Kategorileri

Toplam **383** referans uzantı üzerindeki ayrıntılı kapsam matrisi için [**`docs/FORMAT_COVERAGE.md`**](docs/FORMAT_COVERAGE.md) belgesine bakın (**Tam: 250**, **Kısmi: 78**, **Sadece Analiz: 55**).

- **Metin, Kod & Yapılandırma**: Monaco Editor (`UTF-8`, `UTF-16`, `Windows-1254`), `.md` (DOMPurify temizlemeli önizleme + kaynak geçişi), `.html`/`.htm` (korumalı sandbox önizleme), `.ipynb` (Jupyter hücreleri), `.log` (seviye filtreleme), `.diff`/`.patch`, `.json`/`.xml` (katlanabilir ağaç görünümü), `.env`/`.conf`/`.scss`/`.graphql`/`.proto`/`.tf` vb.
- **Belgeler & Ofis**: `PDF.js` ile yerli PDF, `Mammoth` ile `.docx`/`.docm`/`.dotx`, `SheetJS CE 0.20.3` ile `.xlsx`/`.xlsm`/`.xlsb`/`.xls`/`.xlt`/`.ods`/`.csv`/`.tsv`, `.pptx`/`.pptm` slayt ve konuşmacı notu, hafif `.rtf` metin çıkarımı; eski `.doc`/`.ppt`/`.odt`/`.odp`/`.odg` için isteğe bağlı LibreOffice bileşeni.
- **Görseller, Vektör & RAW**: `PNG`, `JPEG/JPE/JFIF`, `GIF`, `WebP`, `BMP`, `ICO/CUR`, `AVIF`, saf JS `Netpbm` (`.pbm`/`.pgm`/`.ppm`), sekmeli `SVG` (Görsel + Kaynak), gömülü EXIF RAW önizlemesi; `HEIC`, `TIFF`, `TGA`, `PSD`, `EXR`, `CR2/CR3/NEF/NRW/ARW/DNG/ORF/RW2` vb. için isteğe bağlı ImageMagick; `EPS`/`PS`/`AI` için isteğe bağlı Ghostscript (`-dSAFER`).
- **Ses & Video**: Güvenli `app-file://` akış protokolü, FFprobe akış/kodek inceleme ve yerleşik FFmpeg dönüştürme önbelleği.
- **Arşivler & Disk İmajları**: Çıkarma yapmadan içerik listeleme (`zip`, `tar`, `tgz`, `gz`, `bz2`, `xz`, `zst`, `lz4`, `7z`, `rar`, `msix`, `appx`, `iso`, `img`, `vhd`, `vhdx`, `vmdk`, `dmg`, `cab`, `deb`, `rpm`).
- **3B Modeller & CAD**: `Three.js` ile `.stl`, `.obj`, `.gltf`, `.glb`, `.ply`, `.fbx`, `.3mf`, `.dae`; 2B katmanlı `.dxf` çizimi; `.dwg` sürüm/metadata/küçük resim; `.step`/`.iges`/`.brep` metin başlık incelemesi.
- **Veritabanı, GIS & Bilimsel**: Salt okunur `SQLite` (`.db`, `.sqlite`, `.gpkg`, `.mbtiles`), `Parquet`, `GeoJSON`/`KML`/`KMZ`/`GPX`/`Shapefile`, `HDF5`, `NetCDF`, `FITS`, `DICOM` (PHI alanları maskeli), `NumPy` (`.npy`/`.npz`), `MATLAB` (`.mat`), `Pickle` (güvenlik engelli şema uyarısı).
- **Çalıştırılabilir & Evrensel Hex Analizi**: `PE`, `ELF`, `Mach-O`, `.class`, `.jar`, `.war`, `.apk`, `.dex`, `.wasm` başlık/bölüm/entropi/import analizi (dosya asla çalıştırılmaz); bilinmeyen veya bozuk her dosya için akışlı `Hex | Strings | Entropi | Bilgi (MD5/SHA-1/SHA-256)` görünümü.

## Kurulum (Windows)

- **Kurulum Paketi**: `dist/openanyfile-1.0.0-setup.exe` (NSIS, tek tık değil, kurulum klasörü seçilebilir). Sağ tık **"Birlikte Aç"** menüsü kurulum sihirbazında **isteğe bağlı** onay kutusu olarak sunulur (varsayılan kapalıdır, mevcut dosya varsayılanlarını değiştirmez).
- **Taşınabilir Sürüm**: `dist/openanyfile-1.0.0-portable.exe`.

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
```

## Mimari Özeti

Ayrıntılar [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) içindedir:
- Her format ailesi [`src/renderer/src/viewers/`](src/renderer/src/viewers) altında bağımsız bir eklenti olarak tanımlanır ve puan tabanlı kayıt defterinden (`registry.ts`) seçilir.
- Tüm dosya I/O, magic-bytes tespiti, metadata okuma (ExifTool) ve dönüştürme araçları (`execFile`) ana süreçte (`src/main/`) çalışır; renderer ile iletişim yalnızca `contextBridge` IPC üzerinden gerçekleşir.
- Çöken veya ayrıştırılamayan dosyalar otomatik olarak güvenli `Analiz (HexViewer)` görünümüne düşer.

## Güvenlik İlkeleri

- **Asla çalıştırmaz**: `.exe`, `.dll`, `.elf`, `.bat`, `.ps1`, `.vbs`, `.wasm`, `.pkl` veya makrolu/kötü amaçlı dosyalar yalnızca pasif byte/başlık ayrıştırmayla okunur; varsayılan uygulamayla açmada çalıştırılabilir/betik engel listesi uygulanır.
- **Sandbox & İzolasyon**: Ana pencere `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true`, açılır pencere engelleme (`setWindowOpenHandler -> deny`) ve uzak bağlantı yasaklayan katı CSP (`default-src 'self'`) ile çalışır.
- **İçerik Temizleme**: Markdown, HTML, EML ve EPUB içerikleri `DOMPurify` + `sandbox=""` iframe + `default-src 'none'` CSP altında gösterilir; PNG/JPEG dışı uzak kaynaklar yüklenmez.
- **Araç Güvenliği**: ImageMagick kısıtlayıcı `policy.xml` ile (`MVG/MSL/URL/HTTPS` kapalı), Ghostscript zorunlu `-dSAFER` bayrağıyla (`-dNOSAFER` reddedilerek) ve `SQLite` yalnızca `query_only = ON; trusted_schema = OFF` modunda çalışır.

## İsteğe Bağlı Bileşenler

Paket boyutunu küçük tutmak için büyük araçlar uygulama içine gömülmez; gerektiğinde kullanıcının açık onayı, HTTPS alan adı doğrulaması, HTTP Range kaldığı yerden devam (resume) ve SHA-256 doğrulaması ile `userData/components/` altına indirilir:

| Bileşen | Sürüm | Yaklaşık İndirme | Kaynak Doğrulama | Kapsadığı Formatlar |
| --- | --- | --- | --- | --- |
| **ImageMagick Portable** | `7.1.2-36` | ~11,6 MiB (`.7z`) | GitHub Release + SHA-256 | `HEIC`, `HEIF`, `PSD`, `PSB`, `TGA`, `TIFF`, `EXR`, `DDS`, kamera RAW |
| **Ghostscript** | `10.08.0` | ~62,1 MiB (`.exe` / `7z`) | GitHub (`ArtifexSoftware`) + SHA-256 (`AGPL-3.0`) | `.eps`, `.ps`, PostScript `.ai` (`-dSAFER` zorunlu) |
| **LibreOffice** | `26.2.7.3` | ~355,8 MiB (`.msi`) | Document Foundation Archive + SHA-256 | `.doc`, `.dot`, `.ppt`, `.pps`, `.odt`, `.odp`, `.odg`, tam sayfa `.rtf` |

## Bilinen Sınırlar

- `.dwg`, `.step`/`.stp`, `.iges`/`.igs` ve `.brep` dosyaları şu an sürüm, başlık ve gömülü küçük resim analiziyle sınırlıdır (tam 3B katı model için `opencascade.js` isteğe bağlı bileşen adayıdır).
- DRM şifreli `.mobi`/`.azw`/`.azw3`/`.kf8` e-kitaplar ve Python `.pkl`/`.pickle` serileştirmeleri teknik/güvenlik nedenleriyle yüklenmez.
- Sıkıştırılmış (encapsulated JPEG/JPEG2000) çok-parçalı DICOM piksel verileri henüz dekode edilmez.
- İkili Microsoft `.pst`/`.ost`, `.evtx`, `.dmp`, `.pdb`, `.blend`, `.indd`, `.vsdx` ve `.pcap`/`.pcapng` uzantıları `HexViewer` (`Hex | Strings | Entropi | Bilgi`) düzeyinde analiz edilir.

## Elle Güncelleme

Gizlilik ve katı çevrimdışı güvenlik ilkesi gereği OpenAnyFile **otomatik güncelleme kontrolü yapmaz** ve arka planda herhangi bir sunucuya ağ isteği göndermez:

1. Yeni sürüm yayınlandığında kurulum (`openanyfile-<sürüm>-setup.exe`) veya taşınabilir (`openanyfile-<sürüm>-portable.exe`) paketini ve yanında paylaşılan `SHA256SUMS.txt` dosyasını edinin.
2. İndirdiğiniz dosyanın özetini doğrulayın (`Get-FileHash .\openanyfile-<sürüm>-setup.exe -Algorithm SHA256`) ve `SHA256SUMS.txt` içindeki değerle karşılaştırın.
3. Doğrulama eşleştikten sonra yeni kurulum paketini çalıştırarak güncelleyin veya eski portable ikiliyi yenisiyle değiştirin. (Kullanıcı ayarlarınız ve `userData/components/` altında kurduğunuz isteğe bağlı bileşenler korunur.)

## Kod İmzalama ve Windows SmartScreen

Dağıtım paketleri şu aşamada ticari veya EV kod imzalama sertifikası olmadan üretildiğinden, Windows yeni veya imzasız çalıştırılabilir dosyalarda **Microsoft Defender SmartScreen** uyarısı gösterebilir (*"Windows kişisel bilgisayarınızı korudu"*). Sertifika edinildiğinde `electron-builder` üzerinden imzalı dağıtım almak için:

1. Geçerli bir Authenticode kod imzalama sertifikası (`.pfx` veya bulut HSM / Azure Trusted Signing / donanım token) edinin.
2. Sertifika bilgilerini ortam değişkenleriyle sağlayın (`CSC_LINK` ve `CSC_KEY_PASSWORD` veya EV token yapılandırması; gizli anahtarları asla repoya eklemeyin).
3. `npm run build:win` komutunu çalıştırın ve imzayı doğrulayın (`signtool verify /pa /v dist\openanyfile-1.0.0-setup.exe`).

## Lisans

Bu projenin ana kaynak kodu için **henüz açık kaynak veya özel bir lisans seçilmemiştir** (lisans seçimi proje sahibinin kararına bırakılmıştır; bu nedenle depoda henüz `LICENSE` dosyası bulunmamaktadır). Paketle birlikte gelen ve kullanıcı onayıyla indirilen üçüncü taraf araç/kütüphanelerin lisans bildirimleri için [`docs/THIRD_PARTY_LICENSES.md`](docs/THIRD_PARTY_LICENSES.md) dosyasına ve uygulama içindeki **Hakkında** ekranına bakın.
