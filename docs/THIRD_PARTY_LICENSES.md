# Üçüncü Taraf Araçlar ve Lisans Bildirimleri

> **Teknik Bilgilendirme Notu**: Bu belge yalnızca paketlenmiş ve isteğe bağlı indirilen bağımlılıkların teknik lisans envanteridir; **hukuki tavsiye değildir**. Üretim veya ticari dağıtım öncesinde ilgili tüm lisans metinleri ve ikili derleme bayrakları ayrıca incelenmelidir.

Uygulamanın kendi kaynak kodu **MIT** lisansı altındadır ([`LICENSE`](../LICENSE)). `ffmpeg-static` ve `ffprobe-static` (GPLv3 ikilileri) projeden kaldırılarak isteğe bağlı **BtbN FFmpeg LGPL** bileşenine taşınmıştır; böylece kurulum paketinde **hiçbir GPLv3 ikilisi gömülü değildir**. Üretim (`dependencies`) bağımlılıkları (`package-lock.json` üzerinden denetlenen): `MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause`, `ISC`, `BlueOak-1.0.0`, `(MIT AND Zlib)`, `CC0-1.0`, Public Domain (`jsfive`), `BSD` (`wreck`), `(MIT AND BSD-3-Clause)`, `MPL-2.0 OR Apache-2.0` (`dompurify` — `Apache-2.0` seçili), `MIT OR GPL-3.0-or-later` (`jszip` — `MIT` seçili) ve `LGPL-2.1` (`chmlib-ts`, `occt-import-js`).

## Öne Çıkan Paketler ve İkili Araçlar Tablosu

| Paket / Araç | Sürüm | Lisans | Copyleft | Uygulamaya Dahil Etme Biçimi | Resmî Kaynak Kodu / Proje Bağlantısı | Kurulum Paketindeki Lisans Metni |
| --- | --- | --- | --- | --- | --- | --- |
| `electron` | `^44.7.2` (`44.12.1`) | `MIT` (+ Chromium/Node alt lisansları) | Hayır (ana çerçeve MIT; Chromium üçüncü taraf bildirimleri dahil) | Gömülü çalıştırıcı (`OpnexaViewer.exe` / `.app` / AppImage) | https://github.com/electron/electron | `LICENSE.electron.txt`, `LICENSES.chromium.html` |
| `exiftool-vendored` / `exiftool-vendored.exe` / `.pl` | `39.4.0` / `13.64.0` | npm `MIT`; ExifTool dual-license (**`Artistic-1.0 OR GPL-1.0-or-later`**) | **Evet (Çift lisanslı: Artistic veya GPL)** | **Ayrı binary (`asarUnpack`)**: Windows'ta `.exe`, macOS/Linux'ta `.pl` | https://exiftool.org/ · https://photostructure.github.io/exiftool-vendored.js/ | `resources/licenses/exiftool-vendored-LICENSE.txt` |
| `7zip-bin` / `7za` | `5.2.0` (7-Zip `21.07`) | npm `MIT`; `7za` **`LGPL-2.1-or-later`** (unRAR kodu içermez) | **Evet (Zayıf Copyleft — LGPL-2.1+)** | **Ayrı binary (`asarUnpack`)**: platforma göre yalnız `win/x64`, `mac` veya `linux/x64` | https://www.7-zip.org/download.html · https://github.com/develar/7zip-bin | `resources/licenses/7zip-bin-LICENSE.txt` |
| `chmlib-ts` | `0.3.0` | **`LGPL-2.1`** | **Evet (Zayıf Copyleft — LGPL-2.1)** | **Ayrı değiştirilebilir modül (`asarUnpack`)**: `resources/app.asar.unpacked/node_modules/chmlib-ts/dist/index.js` (`src/main/chm.ts` harici dinamik `import`; kullanıcı değiştirebilir) | https://www.npmjs.com/package/chmlib-ts · http://www.jedrea.com/chmlib/ | `resources/licenses/chmlib-ts-LGPL-2.1.txt` (`COPYING`) |
| `occt-import-js` (OpenCASCADE WASM) | `0.0.23` | **`LGPL-2.1`** | **Evet (Zayıf Copyleft — LGPL-2.1)** | **Ayrı değiştirilebilir modül + WASM (`asarUnpack`)**: `resources/app.asar.unpacked/node_modules/occt-import-js/dist/` (`src/main/cadMesh.ts` dinamik yükleme) | https://github.com/kovacsv/occt-import-js · https://dev.opencascade.org/ | `resources/licenses/occt-import-js-LGPL-2.1.txt` & `resources/licenses/occt-LGPL-2.1.txt` |
| `dompurify` | `3.5.1` | `MPL-2.0 OR Apache-2.0` (`Apache-2.0` seçili) | Seçime bağlı (`Apache-2.0` uyumlu) | Gömülü (Vite renderer bundle) | https://github.com/cure53/DOMPurify | `node_modules/dompurify/LICENSE` |
| `jszip` | `3.10.2` | `MIT OR GPL-3.0-or-later` (`MIT` seçili) | Hayır (`MIT` seçili) | Gömülü (npm bağımlılığı) | https://github.com/Stuk/jszip | `node_modules/jszip/LICENSE.markdown` |
| `djvu-rs` (WASM) | `0.46.0` | `MIT` | Hayır | Gömülü (`out/renderer/assets/djvu_rs_bg*.wasm`) | https://github.com/matyushkin/djvu-rs | `resources/licenses/djvu-rs-MIT.txt` |
| `pdf-lib` / `fontkit` / `pngjs` / `fflate` / `js-yaml` | `1.17.1` / `3.0.0` / `7.0.0` / `0.8.3` / `4.3.2` | `MIT` | Hayır | Gömülü (`app.asar` — dönüştürücü eklentileri) | İlgili GitHub depoları | `node_modules/*/LICENSE*` |
| `mdb-reader` / `pst-extractor` / `fzstd` | `3.2.2` / `1.12.0` / `0.1.1` | `MIT` | Hayır | Gömülü (`app.asar`; `pst-extractor/example` hariç) | İlgili GitHub depoları | `node_modules/*/LICENSE` |
| `jsfive` | `0.4.2` | `Public Domain` (`LICENSE.txt`) | Hayır | Gömülü (`app.asar`) | https://github.com/usnistgov/jsfive | `node_modules/jsfive/LICENSE.txt` |
| `xlsx` (SheetJS CE) / `pdfjs-dist` | `0.20.3` / `6.5.438` | `Apache-2.0` | Hayır | Gömülü (`app.asar` / Vite renderer) | https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz | `node_modules/*/LICENSE` |
| `mammoth` / `fast-xml-parser` / `three` / `monaco-editor` | — | `BSD-2-Clause` / `MIT` | Hayır | Gömülü (`app.asar` / Vite renderer) | İlgili GitHub depoları | `node_modules/*/LICENSE*` |
| **FFmpeg / FFprobe (`BtbN/FFmpeg-Builds`)** | `8.1.4` (`autobuild-2026-12-06-12-40`) | **`LGPL-2.1-or-later` / `LGPL-3.0`** (GPL bayrağı yok, OpenH264 BSD ile) | **Evet (Zayıf Copyleft — LGPL)** | **İsteğe bağlı indirme** (`userData/components/ffmpeg`): Win64 shared `.zip` (SHA-256 `ad928fad6b559d505922dadb4e28f827b9972ae8db5c2cdb2cff10e78e4c2027`), Linux64 static `.tar.xz` (SHA-256 `9740b38685700d9d66cee90398c201d1905839d4d0fc3f0f3af35fa89fb92425`) | https://github.com/FFmpeg-Builds/FFmpeg-Builds · https://ffmpeg.org/download.html | İndirilen klasörde `LICENSE.txt` |
| **ImageMagick Portable** | `7.1.2-36` | `ImageMagick License` (Apache-2.0 benzeri + delegate lisansları) | Delegate'lere bağlı | **İsteğe bağlı indirme** (Win64; SHA-256 `e7c705840e2d989eb9fdbd5c2ac87c5b7a9f95b97daee1a1e6e66aa152548ae5`) | https://github.com/ImageMagick/ImageMagick | İndirilen klasörde `LICENSE.txt` ve `NOTICE.txt` |
| **Ghostscript (`gs10080`)** | `10.08.0` | **`AGPL-3.0-or-later`** (ticari lisans için Artifex) | **Evet (Ağ Copyleft — AGPLv3)** | **İsteğe bağlı indirme** (Win64 `userData/components/ghostscript`; SHA-256 `52a91b8bf09298788d7a57b9206127026c23eacd75405f0a131e26dc381dce50`, `-dSAFER` zorunlu) | https://github.com/ArtifexSoftware/ghostpdl · https://github.com/ArtifexSoftware/ghostpdl-downloads | Kurulan `ghostscript/` dizini içinde upstream lisans dosyaları |
| **LibreOffice** | `26.2.7.3` | **`MPL-2.0`** | **Evet (Dosya bazlı Copyleft — MPLv2)** | **İsteğe bağlı indirme** (Win64 `userData/components/libreoffice`; SHA-256 `480fecf759fc6393bd614fbf43753eb95a8198fc1a065d41b727e3b664cd1e59`) | https://downloadarchive.documentfoundation.org/libreoffice/old/26.2.7.3/win/x86_64/ | Çıkarılan `libreoffice/` klasörü içindeki `LICENSE` ve `CREDITS.fodt` |

---

## Proje Lisansı (`MIT`) ile Copyleft Bağımlılıkların Uyumluluğu (Teknik Değerlendirme)

1. **Ana Kurulum Paketinde GPLv3 Çakışması Yoktur**:
   - Önceden paketlenen `ffmpeg-static` (`6.1.1-essentials`) ve `ffprobe-static` (`4.0.2`) `--enable-gpl --enable-version3` ikilileri kaldırılmış ve kurulum paketinden tamamen çıkarılmıştır.
   - Yeni medya ve görüntü dönüştürme yolu, yalnızca kullanıcının onayıyla indirilen **LGPL derlemeli BtbN FFmpeg (`8.1.4`)** (`win64-lgpl-shared` / `linux64-lgpl`) kullanır (`--enable-gpl` bayrağı içermez). Bu sayede dağıtılan Opnexa Viewer kurulum/taşınabilir paketlerinin MIT lisansı ile GPLv3 dağıtım çakışması ortadan kalkmıştır.
2. **LGPL-2.1 Modüllerin Kullanıcı Tarafından Değiştirilebilirliği (`chmlib-ts`, `occt-import-js`, `7zip-bin`)**:
   - `chmlib-ts` (`0.3.0`) ve `occt-import-js` (`0.0.23`), `electron-builder.yml` içinde `asarUnpack` kapsamına alınmış ve `src/main/chm.ts` ile `src/main/cadMesh.ts` içinden çalışma zamanında **harici/paketlenmemiş dizinden** (`resources/app.asar.unpacked/node_modules/...`) dinamik olarak yüklenmektedir. Böylece son kullanıcı, uygulamayı yeniden derlemeden bu LGPL-2.1 kütüphanelerini kendi uyumlu sürümleriyle değiştirebilir.
   - İlgili `COPYING` / `license.*.txt` tam lisans metinleri kurulum paketinin `resources/licenses/` klasörüne kopyalanır.

## Copyleft Lisans Özet Metinleri (`resources/licenses/` Altında)

- **GNU LGPL-2.1 (`chmlib-ts`, `occt-import-js`, `7zip-bin`, `resources/licenses/chmlib-ts-LGPL-2.1.txt`, `resources/licenses/occt-*.txt`, `resources/licenses/7zip-bin-LICENSE.txt`)**: Kütüphane telif/garanti bildirimlerinin korunması ve kullanıcının kendi değişiklikleri için kütüphaneyi yeniden bağlayabilmesi / değiştirebilmesi gerekir (`asarUnpack` ile sağlanmıştır).
- **Artistic License / GPL (`exiftool-vendored`, `resources/licenses/exiftool-vendored-LICENSE.txt`)**: ExifTool çift lisans koşullarından biri altında telif bildirimleri korunarak dağıtılır.
- **LGPL FFmpeg (`BtbN/FFmpeg-Builds`)**, **AGPL-3.0-or-later (`Ghostscript`)** ve **MPL-2.0 (`LibreOffice`)**: Ana kurulum paketine gömülmez; yalnız kullanıcı onayı ve SHA-256 doğrulamasıyla indirilir ve kendi lisans koşullarına tabidir.
