# Opnexa Viewer — Uygulama Geneli Denetim Raporu (`APP_AUDIT.md`)

Bu rapor, **Opnexa Viewer v1.0.0** kurulu masaüstü uygulamasının (`<INSTALL_DIR>/OpnexaViewer.exe`) ve taşınabilir paketin (`dist/opnexa-viewer-1.0.0-win-x64-portable.exe`) `NODE_ENV=test` kapalıyken ve yalıtılmış `<USER_DATA>` profilleriyle uçtan uca denetim sonuçlarını, tespit edilen bulguları, uygulanan düzeltmeleri ve doğrulama kanıtlarını içerir.

## 1. Özet ve Denetim Kapsamı

| Denetim Alanı | Durum | Önemli Bulgu / Ölçüm |
| --- | --- | --- |
| 1. Temiz Profil İlk Açılış | Geçti | `WelcomeScreen`, boş son açılanlar, varsayılan `tr` + `dark` (`rgb(27, 27, 31)`) |
| 2. Ayarlar, Tema, Dil, Kısayollar, Hakkında & Gerçek Güncelleme | Düzeltildi ve Geçti | Gerçek `api.github.com` 404 yanıtı kırmızı hata yerine bilgilendirici mesaja dönüştürüldü |
| 3. Sekmeler (24), Klasör Gezgini (10.500), Sürükle-Bırak, Tek Örnek | Geçti | 24 sekme, 5.000 öğe kesimi (1.216 ms), symlink döngüsü koruması, CLI ikinci örnek aktarımı |
| 4. Çevrimdışı Davranış & Tam Ağ İzleme | Geçti | Normal oturumda **0** dış istek; çevrimdışı indirmede net hata + `Hex olarak aç` |
| 5. Büyük Dosyalar (`1 GB`, `200 MB`, `50 MP`, `5000` sayfa PDF) | Düzeltildi ve Geçti | `1 GB` `Strings` V8 OOM çökmesi düzeltildi (`4096 MB` OOM → **470 ms**, 184 MiB RSS) |
| 6. Güvenlik (Tehlikeli açma, XSS, Path Traversal, DevTools/CDP) | Düzeltildi ve Geçti | Paketli uygulamada `devTools: false`, `--remote-debugging-port=9222` engellendi, HTML `style` sertleştirildi |
| 7. Taşınabilir `.exe` Yaşam Döngüsü | Geçti | CLI ile başlatma, `recents.json` kaydı, temiz kapanış ve SFX geçici klasör temizliği |
| 8. Erişilebilirlik & DPI Ölçekleme (`100%` / `150%` / `200%`) | Düzeltildi ve Geçti | `200%` DPI modal taşması, kısa viewport yüksekliği ve `.copy-btn` sarması düzeltildi |
| 9. CI Smoke-Test İş Akışı (`.github/workflows/smoke.yml`) | Eklendi ve Doğrulandı | `windows-latest`, `ubuntu-latest`, `macos-latest` smoke adımları; YAML ve yerel Windows smoke geçti |
| 10. Bilinen Boşluklar (`TASKS.md`) | Güncellendi | Platform bileşenleri, DWG/STEP sınırları, DRM e-kitaplar ve şifreli dosyalar belgelendi |

---

## 2. Tespit Edilen Bulgular (Önem Derecesine Göre) ve Uygulanan Düzeltmeler

### Kritik (Critical)

1. **`1 GB` İkili Dosyada `Strings` Sekmesi V8 Heap OOM Çökmesi (`src/main/analysis.ts`)**
   - **Bulgu**: `extractFileStrings` içinde bayt bayt `asciiRun += String.fromCharCode(byte)` birleştirmesi 4.096 düğümlü düzleştirilmemiş V8 `ConsString` ağaçları üretiyordu. Uzun ASCII dizileri içeren `1 GB` ikili dosyada (`<AUDIT_ARTIFACTS>/large-files/large_1gb.bin`) 50.000 dize biriktiğinde V8 bellek yığını **4.096 MB** sınırına çarpıp ana süreci çökertti (`FATAL ERROR: Reached heap limit`).
   - **Düzeltme**: `asciiScratch` ve `utf16Scratch` sabit `4096` baytlık `Buffer` tamponları kullanıldı; yalnızca dize tamamlandığında `buf.toString('latin1', 0, len)` ile düz V8 dizgisi oluşturuldu. Ek olarak IPC/renderer belleğini sınırlamak için `MAX_STRINGS_TOTAL_BYTES = 16 MiB` tavanı eklendi ve okuma tamponu `1 MiB` yapıldı.
   - **Sonuç**: `1 GB` dosyada `Strings` taraması **470 ms** içinde tamamlandı; ana süreç RSS belleği **184,2 MiB** (`193.183.744 B`) düzeyinde sabit kaldı.

2. **Paketli Uygulamada `--remote-debugging-port=9222` ve DevTools Erişimi (`src/main/index.ts`, `src/main/security.test.ts`)**
   - **Bulgu**: İlk denetimde paketli `<INSTALL_DIR>/OpnexaViewer.exe --remote-debugging-port=9222` başlatıldığında `http://127.0.0.1:9222/json/version` uç noktası erişilebilir durumdaydı (`port9222ReachableBeforeFix: true`) ve `BrowserWindow` `webPreferences` içinde `devTools: !app.isPackaged` açıkça tanımlı değildi.
   - **Düzeltme**:
     - `createWindow()` içinde `devTools: !app.isPackaged` zorunlu kılındı.
     - `hasDisallowedDebugFlags()` ile paketli uygulamada (`app.isPackaged === true`) `--remote-debugging-port` (`=0` dışındaki tüm portlar veya parametresiz bayrak), `--inspect` (`=0` dışındaki tüm portlar veya parametresiz bayrak) ve `--inspect-brk` bayrakları tespit edilip `app.commandLine.removeSwitch(...)` + `app.exit(1)` ile reddedildi (yalnızca otomasyon için `:0` korunur).
     - `browser-window-created` içinde paketli uygulamada `F12` / `Ctrl+Shift+I` engellemesi ve `devtools-opened -> closeDevTools()` savunma katmanı eklendi.
     - `src/main/security.test.ts` yeni güvenlik kontrollerini doğrulayacak şekilde genişletildi.
   - **Sonuç**: Yeniden kurulum sonrası `OpnexaViewer.exe --remote-debugging-port=9222` portu **kapalı** (`port9222Reachable: false`), `F12` ve `Ctrl+Shift+I` DevTools açmıyor (`devToolsAfterKeys: false`).

### Orta (Medium)

3. **Gerçek `api.github.com` Güncelleme Denetiminde HTTP 404 Kullanıcı Deneyimi (`src/main/updateCheck.ts`, `src/shared/types.ts`, `src/renderer/src/i18n.ts`, `src/renderer/src/components/AboutModal.tsx`)**
   - **Bulgu**: GitHub deposunda yalnızca taslak (`draft`) `v1.0.0` sürümü bulunduğundan `/releases/latest` uç noktası gerçek `api.github.com` üzerinde HTTP `404` döndürmektedir. Uygulama bunu kullanıcıya kırmızı hata olarak `"Güncelleme sunucusu 404 yanıtı döndürdü."` biçiminde gösteriyordu.
   - **Düzeltme**: `UpdateCheckResult` birleşimine `'no-published-release'` durumu eklendi; HTTP `404` alındığında hata yerine Türkçe ve İngilizce yerelleştirilmiş bilgi mesajı (`"Henüz yayınlanmış bir sürüm bulunamadı; mevcut sürüm (1.0.0) etkin."`) gösterildi.
   - **Sonuç**: Gerçek `api.github.com` denetiminde kırmızı hata yerine nötr bilgilendirme mesajı görüntülendi.

4. **`200%` DPI Ölçeklemede Modal Taşması ve Kısa Viewport Kaydırması (`src/renderer/src/assets/main.css`)**
   - **Bulgu**: `--force-device-scale-factor=2` (viewport `951×487`) ile çekilen ekran görüntülerinde (`07-dpi-200-settings-modal.png`) `.modal-dialog` yüksekliği pencereyi aşarak üst başlığı ve alt düğmeleri kırpıyordu; ayrıca `.text-editor` `min-height: 360px` nedeniyle dış kaydırma çubuğu oluşuyordu.
   - **Düzeltme**: `.modal-dialog` için `max-height: calc(100vh - 32px); overflow-y: auto;`, `.text-editor` / `.image-viewport` / `.office-document-frame` için `min-height: 220px`, `.ebook-chapter-frame` için `min-height: 240px` uygulandı.

5. **HTML Önizleme Sandbox'ında `style` Özniteliği/Etiketi Tutarsızlığı (`src/renderer/src/viewers/richTextUtils.ts`, `src/renderer/src/viewers/LegacyFormatView.tsx`)**
   - **Bulgu**: `buildSandboxedHtmlPreview` (`HtmlPreviewViewer`, `ChmViewer`, `PstViewer`) CSP tarafından ağa çıkışı engellese de DOMPurify temizliğinde `<style>` etiketi ve `style="..."` özniteliğini (`background:url(https://...)`) `srcDoc` içinde bırakıyordu; oysa `LegacyFormatView.tsx` ve `OfficeViewer.tsx` bunları temizliyordu.
   - **Düzeltme**: `buildSandboxedHtmlPreview` içinde `style`, `input`, `video`, `audio`, `source`, `track`, `svg`, `math` etiketleri ve `style`, `action`, `formaction`, `poster`, `background`, `onerror`, `onload`, `onclick`, `onmouseover` öznitelikleri yasaklandı; `ALLOW_DATA_ATTR: false` ve CSP'ye `base-uri 'none'; form-action 'none'` eklendi (`LegacyFormatView.tsx` CSP'si de eşitlendi).

### Düşük (Low)

6. **Sekme Taşması ve `Bilgi` Sekmesi Kopyala Düğmesi Sarması (`src/renderer/src/assets/main.css`)**
   - **Bulgu**: `11-1gb-hex-info-hashes.png` incelemesinde uzun SHA-256 özeti yanında `.copy-btn` düğmesinin `"Ko / pya / la"` şeklinde satırlara bölündüğü, çoklu sekmede ise `.tab-item` sıkışabildiği görüldü.
   - **Düzeltme**: `.copy-btn` için `flex-shrink: 0; white-space: nowrap;` ve `.tab-item` için `flex-shrink: 0;` eklendi.

---

## 3. Ayrıntılı Denetim Kanıtları

### 3.1 Temiz Profil İlk Açılış, Ayarlar, Tema, Dil, Kısayollar ve Hakkında
- **İlk Açılış (`<USER_DATA>` temizlenmiş)**: `WelcomeScreen` görünür, son açılanlar boş (`"Henüz açılan dosya veya klasör yok."`), varsayılan dil `tr`, tema `dark` (`rgb(27, 27, 31)`).
- **Tema ve Dil Geçişi**:
  - `light` temada gövde arka planı `rgb(255, 255, 255)`, metin `rgb(15, 23, 42)`; `system` modu sistem tercihine uyum sağladı.
  - `en` dili, `light` teması, `defaultStringsMinLength = 8` ve `textFontSize = 16` uygulama yeniden başlatıldıktan sonra kalıcı oldu (`Open File`, `Settings`).
- **Kısayollar**:
  - `Ctrl+,` ayarları açtı; `Escape` kapattı.
  - `?` klavye kısayolları modalını (`8` kısayol satırı) açtı; `Escape` kapattı.
  - `Ctrl+Tab` / `Ctrl+Shift+Tab` sekmeler arasında geçiş yaptı; `Ctrl+W` etkin sekmeyi kapattı.
  - `Ctrl+G` HexViewer'da `#hex-offset-input` alanına odaklandı; `Ctrl+F` Dosya Hakkında panelinde metadata aramasına odaklandı.
- **Hakkında & Lisanslar**:
  - `THIRD_PARTY_LICENSES.md` (`8.500` karakter) yüklendi.
  - Gerçek `api.github.com` güncelleme denetimi: `GET https://api.github.com/repos/Ali8183/Opnexa-Viewer/releases/latest` -> HTTP 404 -> `"Henüz yayınlanmış bir sürüm bulunamadı; mevcut sürüm (1.0.0) etkin."`.

### 3.2 Sekmeler, 10.500 Dosyalık Klasör Gezgini, Sürükle-Bırak, Son Açılanlar ve Tek Örnek Kilidi
- **24 Sekme & Çoklu Sürükle-Bırak**:
  - 5 dosya eşzamanlı sürükle-bırak ile, toplam 24 dosya sekme olarak açıldı.
  - Aynı dosya (`tab-01.txt`) tekrar bırakıldığında yeni sekme oluşturulmadı (24 olarak kaldı) ve mevcut sekmeye odaklanıldı.
  - Sekme sürükle-bırak sıralama (`tab-02.txt` -> ilk sıra) doğrulandı; `×`, orta tık ve `Ctrl+W` kapatma yolları doğrulandı.
  - Arka planda en fazla 2 sekme içeriğinin tutulup diğerlerinin bellekten boşaltılması ve yeniden etkinleştirildiğinde tekrar yüklenmesi doğrulandı.
- **10.500 Dosyalık Klasör (`<AUDIT_ARTIFACTS>/large-folder/`)**:
  - Klasör Gezgini **1.216 ms** içinde açıldı; `"Liste ilk 5.000 öğeyle sınırlandırıldı."` uyarısı ve `5.000` satır render edildi.
  - Windows NTFS junction (`loop-back -> large-folder`) döngüsel bağ olarak algılandı (`is-loop` devre dışı satır); alt klasördeki `nested-file.txt` açıldı, `file-0001` filtresi 10 sonuca daralttı, klasör kapatıldı.
- **Son Açılanlar (`recents.json`)**: 20 öğe üst sınırı, tekil öğe silme (`20 -> 19`), son açılanlardan yeniden açma ve tümünü temizleme doğrulandı.
- **Tek Örnek Kilidi (`SKIP_SINGLE_INSTANCE_LOCK` kapalı)**: İkinci `OpnexaViewer.exe <dosya>` çağrısı çıkış kodu `0` ile kapandı ve `tab-11.txt` ilk pencerede yeni sekme olarak açılıp odaklandı.

### 3.3 Tam Ağ İzleme ve Çevrimdışı Davranış

Ağ izleme hem Chromium/renderer (`session.defaultSession.webRequest.onBeforeRequest` + Playwright `page.on('request')`) hem Electron ana süreci (`globalThis.fetch`, `node:http.request`, `node:https.request`, `node:dns.lookup`) hem de Windows çekirdek soketleri (`Get-NetTCPConnection`) üzerinden yapıldı:

| Senaryo | Chromium Dış İstek | Ana Süreç `fetch`/`http`/`dns` | Dış TCP Soketi | Sonuç |
| --- | --- | --- | --- | --- |
| Normal oturum (`10` yerel dosya: `.txt`, `.png`, `.pdf`, `.html`, `.svg`, `.md`, `.eml`, `.docx`, `.sqlite`, `.step`) | `0` | `0` | `0` | Sıfır arka plan ağı doğrulandı |
| Çevrimdışı simülasyon (`ENOTFOUND`): `.doc`, `.ppt`, `.heic`, `.tga`, `.eps`, `.avi` üzerinde `İndir` | `0` | Yalnızca kullanıcının tıkladığı resmi bileşen URL'leri (5 yeniden deneme) | `0` | Net `ENOTFOUND` hatası + `Hex olarak aç` |
| Çevrimdışı elle güncelleme denetimi | `0` | `GET https://api.github.com/repos/Ali8183/Opnexa-Viewer/releases/latest` | `0` | `"Güncelleme denetimi başarısız oldu: fetch failed"` |
| Çevrimiçi elle güncelleme denetimi | `0` | `GET https://api.github.com/repos/Ali8183/Opnexa-Viewer/releases/latest` | Yalnız GitHub API | `"Henüz yayınlanmış bir sürüm bulunamadı; mevcut sürüm (1.0.0) etkin."` |

Çevrimdışı bileşen testi yapılan resmi uç noktalar (yalnızca kullanıcı `İndir` düğmesine bastığında):
- `https://downloadarchive.documentfoundation.org/libreoffice/old/26.2.7.3/win/x86_64/LibreOffice_26.2.7.3_Win_x86-64.msi` (`.doc`, `.ppt`)
- `https://github.com/ImageMagick/ImageMagick/releases/download/7.1.2-36/ImageMagick-7.1.2-36-portable-Q16-HDRI-x64.7z` (`.heic`, `.tga`)
- `https://github.com/ArtifexSoftware/ghostpdl-downloads/releases/download/gs10080/gs10080w64.exe` (`.eps`)
- `https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/download/autobuild-2026-12-06-12-40/ffmpeg-n8.1.4-4-g49be4137df-win64-lgpl-shared-8.1.zip` (`.avi`)

### 3.4 Büyük Dosya Ölçümleri

| Test Dosyası | Viewer | Açılış / İşlem Süreleri | Bellek (Ana Süreç RSS / HeapUsed) | Not |
| --- | --- | --- | --- | --- |
| `1 GB` ikili (`large_1gb.bin`) | `HexViewer` | Açılış: **175 ms** · Metin/Hex arama: **304 ms** · `Strings`: **470 ms** (`4.096` sonuç, kısaltıldı) · `Entropi`: **6.095 ms** (`256` blok) · `Bilgi` MD5/SHA-1/SHA-256: **4.002 ms** | `184,2 MiB` / `45,5 MiB` | `Ctrl+G` (`0x20000000`) anında atladı; arayüz donmadı |
| `200 MB` metin (`large_200mb.txt`) | `TextViewer` | Açılış: **1.010 ms** | `198,7 MiB` / `45,7 MiB` | `"Dosya kısaltıldı. İlk 5 MB gösteriliyor."` |
| `50 MP` PNG (`10000×5000`, `large_50mp.png`) | `ImageViewer` | Yükleme: **101 ms** (`< 10 sn`) | Açıkken `+2,6 MiB` RSS; sekme kapanınca Blob URL iptal edildi | `Sığdır` ve tekerlek zoom (`11%`) akıcı |
| `5.000` sayfalık PDF (`large_5000p.pdf`) | `PdfViewer` | Açılış + Sayfa 1 çizimi: **522 ms** · Sayfa 2 geçişi: **59 ms** | `199,8 MiB` / `46,0 MiB` | `"Sayfa 1 / 5000"` -> `"Sayfa 2 / 5000"` |

*(Denetim tamamlandıktan sonra büyük geçici dosyalar — `1 GB` `.bin`, `200 MB` `.txt`, `50 MP` `.png`, `5000` sayfalık `.pdf` ve `10.500` dosyalık klasör — disk alanı için temizlenmiştir.)*

### 3.5 Güvenlik Doğrulamaları
- **Tehlikeli Dosyalar (`safeOpen.ts`)**:
  - `probe.exe`, `probe.bat`, `probe.lnk` uygulama içinde yalnız salt okunur analiz/metin olarak açıldı (çalıştırılmadı); `shell:openWithDefault` her üçünü de `"Güvenlik nedeniyle çalıştırılabilir dosyalar, betikler veya kısayollar dış uygulamayla açılamaz."` ile reddetti.
  - `MZ` başlığı taşıyan sahte `disguised.txt` magic-bytes kontrolüyle `"Dosya başlığı çalıştırılabilir biçim içerdiğinden dış uygulamayla açılamaz."` hatasıyla reddedildi.
- **XSS ve Uzak Ağ İsteği Sondaları (`.html`, `.svg`, `.eml`, `.md`, `.epub`)**:
  - `<script>`, `onerror=`, `onload=`, `<iframe>`, `<link>`, `<style>url(https://...)`, `<img src="https://...">` yükleri tüm biçimlerde **0** betik çalışması ve **0** dış ağ isteğiyle etkisizleştirildi.
  - `.html`, `.eml`, `.epub` önizlemeleri `<iframe sandbox="">` ve `default-src 'none'; ... base-uri 'none'; form-action 'none'` CSP ile yalıtıldı; `.svg` `<img>` `blob:` URL'si olarak açıldı.
- **Path Traversal (`../`)**:
  - `folder:openFile` kök dışı yola `"Erişim reddedildi: yol seçilen kök klasörün dışında."` döndürdü.
  - `model:readAsset` `../outside-secret.mtl` isteğini `"Model kaynak dosyasının adı geçersiz."` ile reddetti.
  - `chm.ts` (`normalizeChmPath`) ve `office/parser.ts` (`isUnsafeEntryName`) `../` girdilerini reddeder.
- **Pencere Sertleştirme ve CSP**:
  - `BrowserWindow`: `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true`, `devTools: !app.isPackaged`, `setWindowOpenHandler -> deny`.
  - CSP: `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' app-file:; worker-src 'self' blob:; connect-src 'self' app-file:`.
  - Paketli `OpnexaViewer.exe` üzerinde `F12`, `Ctrl+Shift+I` ve `--remote-debugging-port=9222` engellendi.

### 3.6 Taşınabilir `.exe` (`dist/opnexa-viewer-1.0.0-win-x64-portable.exe`) Yaşam Döngüsü
- `child_process.spawn` ile CLI argümanı olarak örnek `.txt` dosyası ve yalıtılmış `<USER_DATA>` verilerek başlatıldı.
- NSIS SFX alt süreç olarak `OpnexaViewer.exe` (`MainWindowHandle != 0`, başlık `"Opnexa Viewer"`) çıkardı ve açılan dosya `<USER_DATA>/recents.json` dosyasına kaydedildi.
- `logs/` dizini temiz kaldı; `CloseMainWindow` ile kapatıldığında taşınabilir süreç çıkış kodu `0` ile sonlandı, geride `OpnexaViewer` süreci kalmadı ve geçici SFX çıkarma klasörü tamamen temizlendi.

### 3.7 Erişilebilirlik, DPI Ekran Görüntüleri ve CI Smoke-Test İş Akışı
- Klavye odak halkaları (`:focus-visible`) koyu (`#58a6ff`) ve açık (`#2563eb`) temalarda doğrulandı.
- `100%`, `150%` ve `200%` ölçeklemelerde düzen kırpılması olmadığı görsel olarak doğrulandı.
- İncelenen ekran görüntüleri (`<AUDIT_ARTIFACTS>/screenshots/app/`):
  - `01-clean-first-launch-dark-tr.png`
  - `02-light-en-focus-ring.png`
  - `03-shortcuts-modal.png`
  - `04-about-real-update-check.png`
  - `05-dark-focus-ring.png`
  - `06-dpi-100.png`, `06-dpi-150.png`, `06-dpi-200.png`
  - `07-dpi-200-settings-modal.png`
  - `08-24-tabs.png`
  - `09-large-folder-explorer.png`
  - `10-offline-doc-hex-fallback.png`
  - `11-1gb-hex-info-hashes.png`
  - `12-200mb-text-truncated.png`
  - `13-50mp-image.png`
  - `14-5000p-pdf.png`
- `.github/workflows/smoke.yml` (`permissions: contents: read`, sabitlenmiş action sürümleri, gizli anahtarsız):
  - `windows-latest`: `npm run build:win`, NSIS sessiz kurulum -> açılış -> `_?=` sessiz kaldırma + portable `.exe` smoke testi.
  - `ubuntu-latest`: `npm run build:linux`, `APPIMAGE_EXTRACT_AND_RUN=1`, `xvfb-run` ile `.AppImage` smoke testi.
  - `macos-latest`: `npm run build:mac`, `hdiutil attach` / `if: always()` `hdiutil detach` ile `.dmg` smoke testi.

## 4. Düzeltilemeyen / Kapsam Dışı Öğeler
- macOS (`darwin-arm64`/`darwin-x64`) ve Linux (`linux-x64`) üzerinde `ImageMagick`, `Ghostscript` ve `LibreOffice` isteğe bağlı bileşenleri (ayrıca macOS üzerinde `FFmpeg`) doğrulanmış resmi dağıtım paketleri tanımlanmadığı için `"yapılandırılmadı"` durumu döndürür; yerleşik görüntüleyiciler ve `HexViewer` çalışmaya devam eder (`TASKS.md` içinde belgelendi).
- Windows/macOS ikilileri kod imzalama/notarization olmadan üretildiğinden SmartScreen/Gatekeeper uyarısı görülebilir.
- `ubuntu-latest` ve `macos-latest` smoke iş akışı adımları YAML sözdizimi olarak doğrulandı; gerçek runner yürütmesi uzak push onayından sonra GitHub Actions üzerinde gerçekleşecektir.
