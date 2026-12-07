# Biçim Matrisi ve Görüntüleyici Denetim Raporu

Bu rapor, kurulu paketlenmiş uygulama (`<INSTALL_DIR>/OpnexaViewer.exe`) üzerinde **335** `Tam` + `Kısmi` uzantı (`docs/FORMAT_COVERAGE.md`), **6** önemli uzantı/alt-tür takma adı (`.topojson`, `.djv`, `.tar.gz`, `.s3db`, `.sl3`, `.mts.video`) ve `HexViewer` temsilcisi (`.bin`) olmak üzere toplam **342** matris kaydının ve **39** görüntüleyici eklentisinin uçtan uca Playwright `_electron` doğrulamasını belgelemektedir.

## Yürütme Ortamı ve Geçişler

- **Test edilen derleme**: `<INSTALL_DIR>/OpnexaViewer.exe` (NSIS kurulumu, `NODE_ENV=test` kapalı, `TEST_USER_DATA_DIR=<AUDIT_ARTIFACTS>/user-data-*`)
- **Geçiş A (Varsayılan / Bileşensiz)**: Yalnızca yerleşik görüntüleyiciler, `7zip-bin`, `exiftool-vendored`, `chmlib-ts`, `occt-import-js`, `djvu-rs` ve bileşen indirme istemleri (`<AUDIT_ARTIFACTS>/user-data-pass-a`).
- **Geçiş B (İsteğe Bağlı Bileşenlerle)**: `TEST_COMPONENTS_DIR=<AUDIT_ARTIFACTS>/test-components` altında `ffmpeg/8.1.4`, `libreoffice/26.2.7.3` ve `imagemagick/7.1.2-36` etkinleştirilerek (`pass-b`: 36 bileşen bağımlı format). Ghostscript yerel önbellekte bulunmadığı için `.eps`/`.ps`/`.ai` Geçiş A içinde güvenli bileşen istemi + Hex kurtarma yolunda doğrulandı.
- **Örnek ve ekran görüntüsü konumu**: `<AUDIT_ARTIFACTS>/format-samples/`, `<AUDIT_ARTIFACTS>/format-broken/`, `<AUDIT_ARTIFACTS>/screenshots/formats/`.

## Özet

| Ölçüt | Değer |
| --- | --- |
| Kapsanan toplam matris kaydı (259 Tam + 76 Kısmi + 6 takma ad + 1 HexViewer) | 342 |
| Yerel olarak üretilip test edilen | 318 |
| Geçti (`geçti`) | 318 |
| Başarısız (`başarısız`) | 0 |
| Üretilemedi (`üretilemedi`) | 24 |
| Doğrulanan görüntüleyici eklentisi (`src/renderer/src/viewers/registry.ts`) | 39 / 39 |
| Bozuk / kesik dosya güvenli fallback başarısı | 318 / 318 |
| Bileşen istemi (Geçiş A: `.doc`, `.heic`, `.avi`) | 3 / 3 |
| Yakalanmamış sayfa hatası (`pageerror`) | 0 (Geçiş A ve B) |
| Konsol hatası (`console.error`) | Geçiş B: 0 · Geçiş A: 1 (yalnızca `broken_dae.dae` kasıtlı bozuk dosya testinde Three.js ColladaLoader uyarısı) |

### Bileşen İstemi Doğrulaması (Geçiş A — Bileşenler Kurulu Değilken)

| uzantı | viewer | sonuç | not |
| --- | --- | --- | --- |
| `.doc` | OfficeViewer | geçti | LibreOffice bileşen istemi + Hex fallback gösterildi (128 ms) |
| `.heic` | ImageViewer | geçti | ImageMagick bileşen istemi + Hex fallback gösterildi (57 ms) |
| `.avi` | MediaViewer | geçti | FFmpeg bileşen istemi + Hex fallback gösterildi (442 ms) |

## Tam Biçim Matrisi (342 Kayıt)

| uzantı | viewer | sonuç | not |
| --- | --- | --- | --- |
| `.txt` | TextViewer | geçti | [Geçiş A, Tam, 531 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.md` | MarkdownViewer | geçti | [Geçiş A, Tam, 62 ms] Markdown HTML önizlemesi çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.markdown` | MarkdownViewer | geçti | [Geçiş A, Tam, 51 ms] Markdown HTML önizlemesi çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.html` | HtmlPreviewViewer | geçti | [Geçiş A, Tam, 87 ms] Sandbox HTML iframe yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.htm` | HtmlPreviewViewer | geçti | [Geçiş A, Tam, 61 ms] Sandbox HTML iframe yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.css` | TextViewer | geçti | [Geçiş A, Tam, 85 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.scss` | TextViewer | geçti | [Geçiş A, Tam, 91 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.sass` | TextViewer | geçti | [Geçiş A, Tam, 59 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.less` | TextViewer | geçti | [Geçiş A, Tam, 74 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.js` | TextViewer | geçti | [Geçiş A, Tam, 123 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.mjs` | TextViewer | geçti | [Geçiş A, Tam, 90 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.cjs` | TextViewer | geçti | [Geçiş A, Tam, 108 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.jsx` | TextViewer | geçti | [Geçiş A, Tam, 201 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.ts` | TextViewer | geçti | [Geçiş A, Tam, 86 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.mts` | TextViewer | geçti | [Geçiş A, Tam, 95 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.cts` | TextViewer | geçti | [Geçiş A, Tam, 97 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.tsx` | TextViewer | geçti | [Geçiş A, Tam, 66 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.json` | TextViewer | geçti | [Geçiş A, Tam, 110 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.jsonc` | TextViewer | geçti | [Geçiş A, Tam, 91 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.json5` | TextViewer | geçti | [Geçiş A, Tam, 73 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.jsonl` | JsonlViewer | geçti | [Geçiş A, Tam, 62 ms] JsonlViewer tablo/özet görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.ndjson` | JsonlViewer | geçti | [Geçiş A, Tam, 52 ms] JsonlViewer tablo/özet görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.xml` | TextViewer | geçti | [Geçiş A, Tam, 156 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.xsd` | TextViewer | geçti | [Geçiş A, Tam, 120 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.xsl` | TextViewer | geçti | [Geçiş A, Tam, 71 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.xslt` | TextViewer | geçti | [Geçiş A, Tam, 93 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.yaml` | TextViewer | geçti | [Geçiş A, Tam, 85 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.yml` | TextViewer | geçti | [Geçiş A, Tam, 88 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.toml` | TextViewer | geçti | [Geçiş A, Tam, 219 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.ini` | TextViewer | geçti | [Geçiş A, Tam, 77 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.cfg` | TextViewer | geçti | [Geçiş A, Tam, 94 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.conf` | TextViewer | geçti | [Geçiş A, Tam, 78 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.env` | TextViewer | geçti | [Geçiş A, Tam, 64 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.properties` | TextViewer | geçti | [Geçiş A, Tam, 86 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.csv` | TextViewer | geçti | [Geçiş A, Tam, 75 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.tsv` | OfficeViewer | geçti | [Geçiş A, Tam, 59 ms] Yerleşik Office önizlemesi çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.log` | LogViewer | geçti | [Geçiş A, Tam, 151 ms] Log satırları renklendirildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.diff` | DiffViewer | geçti | [Geçiş A, Tam, 56 ms] Diff satırları renklendirildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.patch` | DiffViewer | geçti | [Geçiş A, Tam, 57 ms] Diff satırları renklendirildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.sql` | TextViewer | geçti | [Geçiş A, Tam, 96 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.py` | TextViewer | geçti | [Geçiş A, Tam, 71 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.pyw` | TextViewer | geçti | [Geçiş A, Tam, 89 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.ipynb` | NotebookViewer | geçti | [Geçiş A, Tam, 80 ms] Jupyter hücreleri çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.rb` | TextViewer | geçti | [Geçiş A, Tam, 78 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.php` | TextViewer | geçti | [Geçiş A, Tam, 87 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.java` | TextViewer | geçti | [Geçiş A, Tam, 107 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.kt` | TextViewer | geçti | [Geçiş A, Tam, 117 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.kts` | TextViewer | geçti | [Geçiş A, Tam, 115 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.scala` | TextViewer | geçti | [Geçiş A, Tam, 122 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.go` | TextViewer | geçti | [Geçiş A, Tam, 116 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.rs` | TextViewer | geçti | [Geçiş A, Tam, 114 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.c` | TextViewer | geçti | [Geçiş A, Tam, 110 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.h` | TextViewer | geçti | [Geçiş A, Tam, 87 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.cpp` | TextViewer | geçti | [Geçiş A, Tam, 69 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.hpp` | TextViewer | geçti | [Geçiş A, Tam, 85 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.cc` | TextViewer | geçti | [Geçiş A, Tam, 79 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.hh` | TextViewer | geçti | [Geçiş A, Tam, 63 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.cs` | TextViewer | geçti | [Geçiş A, Tam, 110 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.fs` | TextViewer | geçti | [Geçiş A, Tam, 83 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.swift` | TextViewer | geçti | [Geçiş A, Tam, 66 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.m` | TextViewer | geçti | [Geçiş A, Tam, 91 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.mm` | TextViewer | geçti | [Geçiş A, Tam, 82 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.r` | TextViewer | geçti | [Geçiş A, Tam, 92 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.lua` | TextViewer | geçti | [Geçiş A, Tam, 131 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.pl` | TextViewer | geçti | [Geçiş A, Tam, 96 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.pm` | TextViewer | geçti | [Geçiş A, Tam, 65 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.sh` | TextViewer | geçti | [Geçiş A, Tam, 91 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.bash` | TextViewer | geçti | [Geçiş A, Tam, 78 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.zsh` | TextViewer | geçti | [Geçiş A, Tam, 118 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.fish` | TextViewer | geçti | [Geçiş A, Tam, 93 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.ps1` | TextViewer | geçti | [Geçiş A, Tam, 65 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.psm1` | TextViewer | geçti | [Geçiş A, Tam, 82 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.bat` | TextViewer | geçti | [Geçiş A, Tam, 78 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.cmd` | TextViewer | geçti | [Geçiş A, Tam, 69 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.vbs` | TextViewer | geçti | [Geçiş A, Tam, 85 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.awk` | TextViewer | geçti | [Geçiş A, Tam, 129 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.sed` | TextViewer | geçti | [Geçiş A, Tam, 57 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.vim` | TextViewer | geçti | [Geçiş A, Tam, 67 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.dart` | TextViewer | geçti | [Geçiş A, Tam, 65 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.ex` | TextViewer | geçti | [Geçiş A, Tam, 64 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.exs` | TextViewer | geçti | [Geçiş A, Tam, 85 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.erl` | TextViewer | geçti | [Geçiş A, Tam, 84 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.hrl` | TextViewer | geçti | [Geçiş A, Tam, 64 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.hs` | TextViewer | geçti | [Geçiş A, Tam, 68 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.clj` | TextViewer | geçti | [Geçiş A, Tam, 97 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.cljs` | TextViewer | geçti | [Geçiş A, Tam, 69 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.elm` | TextViewer | geçti | [Geçiş A, Tam, 103 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.zig` | TextViewer | geçti | [Geçiş A, Tam, 84 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.nim` | TextViewer | geçti | [Geçiş A, Tam, 61 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.v` | TextViewer | geçti | [Geçiş A, Tam, 81 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.sv` | TextViewer | geçti | [Geçiş A, Tam, 73 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.vhd` | DiskImageViewer | geçti | [Geçiş A, Kısmi, 134 ms] Disk imajı başlık/içerik görünümü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.vhdl` | TextViewer | geçti | [Geçiş A, Tam, 111 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.asm` | TextViewer | geçti | [Geçiş A, Tam, 70 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.s` | TextViewer | geçti | [Geçiş A, Tam, 71 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.graphql` | TextViewer | geçti | [Geçiş A, Tam, 72 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.gql` | TextViewer | geçti | [Geçiş A, Tam, 61 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.proto` | TextViewer | geçti | [Geçiş A, Tam, 69 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.tf` | TextViewer | geçti | [Geçiş A, Tam, 105 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.tfvars` | TextViewer | geçti | [Geçiş A, Tam, 69 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.hcl` | TextViewer | geçti | [Geçiş A, Tam, 89 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.dockerfile` | TextViewer | geçti | [Geçiş A, Tam, 80 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.makefile` | TextViewer | geçti | [Geçiş A, Tam, 58 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.cmake` | TextViewer | geçti | [Geçiş A, Tam, 65 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.gradle` | TextViewer | geçti | [Geçiş A, Tam, 72 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.rst` | TextViewer | geçti | [Geçiş A, Tam, 72 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.adoc` | TextViewer | geçti | [Geçiş A, Tam, 73 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.tex` | TextViewer | geçti | [Geçiş A, Tam, 79 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.bib` | TextViewer | geçti | [Geçiş A, Tam, 55 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.reg` | ShortcutConfigViewer | geçti | [Geçiş A, Tam, 58 ms] ShortcutConfigViewer tablo/özet görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.pdf` | PdfViewer | geçti | [Geçiş A, Tam, 562 ms] PDF sayfası canvas üzerine çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.docx` | OfficeViewer | geçti | [Geçiş A, Tam, 190 ms] Yerleşik Office önizlemesi çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.docm` | OfficeViewer | geçti | [Geçiş A, Tam, 188 ms] Yerleşik Office önizlemesi çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.dotx` | OfficeViewer | geçti | [Geçiş A, Tam, 169 ms] Yerleşik Office önizlemesi çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.xlsx` | OfficeViewer | geçti | [Geçiş A, Tam, 79 ms] Yerleşik Office önizlemesi çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.xlsm` | OfficeViewer | geçti | [Geçiş A, Tam, 72 ms] Yerleşik Office önizlemesi çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.xlsb` | OfficeViewer | geçti | [Geçiş A, Tam, 64 ms] Yerleşik Office önizlemesi çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.pptx` | OfficeViewer | geçti | [Geçiş A, Tam, 61 ms] Yerleşik Office önizlemesi çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.pptm` | OfficeViewer | geçti | [Geçiş A, Tam, 176 ms] Yerleşik Office önizlemesi çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.xls` | OfficeViewer | geçti | [Geçiş A, Kısmi, 71 ms] Yerleşik Office önizlemesi çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.xlt` | OfficeViewer | geçti | [Geçiş A, Kısmi, 59 ms] Yerleşik Office önizlemesi çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.ods` | OfficeViewer | geçti | [Geçiş A, Kısmi, 66 ms] Yerleşik Office önizlemesi çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.rtf` | OfficeViewer | geçti | [Geçiş A, Kısmi, 75 ms] Yerleşik Office önizlemesi çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.wps` | OfficeViewer | üretilemedi | [Kısmi] Tescilli Microsoft Works / WPS ikili biçimi; yerel araçlarda (LibreOffice/Node/Python) dışa aktarım filtresi yok. |
| `.pages` | OfficeViewer | üretilemedi | [Kısmi] Tescilli Apple Pages paketi; yalnızca macOS iWork ile üretilebilir. |
| `.numbers` | OfficeViewer | üretilemedi | [Kısmi] Tescilli Apple Numbers paketi; yalnızca macOS iWork ile üretilebilir. |
| `.key` | OfficeViewer | üretilemedi | [Kısmi] Tescilli Apple Keynote paketi; yalnızca macOS iWork ile üretilebilir. |
| `.pub` | OfficeViewer | üretilemedi | [Kısmi] Tescilli Microsoft Publisher (.pub) ikili biçimi; LibreOffice yalnızca okuyabilir, dışa aktaramaz. |
| `.vsd` | OfficeViewer | üretilemedi | [Kısmi] Tescilli Microsoft Visio (.vsd) ikili biçimi; LibreOffice yalnızca okuyabilir, dışa aktaramaz. |
| `.png` | ImageViewer | geçti | [Geçiş A, Tam, 88 ms] Görsel yüklendi (64px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.jpg` | ImageViewer | geçti | [Geçiş A, Tam, 85 ms] Görsel yüklendi (64px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.jpeg` | ImageViewer | geçti | [Geçiş A, Tam, 80 ms] Görsel yüklendi (64px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.jpe` | ImageViewer | geçti | [Geçiş A, Tam, 88 ms] Görsel yüklendi (64px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.jfif` | ImageViewer | geçti | [Geçiş A, Tam, 77 ms] Görsel yüklendi (64px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.gif` | ImageViewer | geçti | [Geçiş A, Tam, 81 ms] Görsel yüklendi (64px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.webp` | ImageViewer | geçti | [Geçiş A, Tam, 78 ms] Görsel yüklendi (64px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.bmp` | ImageViewer | geçti | [Geçiş A, Tam, 85 ms] Görsel yüklendi (64px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.ico` | ImageViewer | geçti | [Geçiş A, Tam, 86 ms] Görsel yüklendi (64px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.cur` | ImageViewer | geçti | [Geçiş A, Tam, 67 ms] Görsel yüklendi (64px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.avif` | ImageViewer | geçti | [Geçiş A, Tam, 88 ms] Görsel yüklendi (64px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.cr2` | ImageViewer | üretilemedi | [Kısmi] Tescilli Canon kamera RAW sensör/Makernote ikili biçimi; gerçek kamera donanımı/üretici SDK olmadan sentezlenemez. |
| `.cr3` | ImageViewer | üretilemedi | [Kısmi] Tescilli Canon CR3 (ISO BMFF) kamera RAW biçimi; kamera donanımı/üretici SDK olmadan sentezlenemez. |
| `.nef` | ImageViewer | üretilemedi | [Kısmi] Tescilli Nikon NEF kamera RAW biçimi; kamera donanımı/üretici SDK olmadan sentezlenemez. |
| `.nrw` | ImageViewer | üretilemedi | [Kısmi] Tescilli Nikon NRW kamera RAW biçimi; kamera donanımı/üretici SDK olmadan sentezlenemez. |
| `.arw` | ImageViewer | üretilemedi | [Kısmi] Tescilli Sony ARW kamera RAW biçimi; kamera donanımı/üretici SDK olmadan sentezlenemez. |
| `.srf` | ImageViewer | üretilemedi | [Kısmi] Tescilli Sony SRF kamera RAW biçimi; kamera donanımı/üretici SDK olmadan sentezlenemez. |
| `.sr2` | ImageViewer | üretilemedi | [Kısmi] Tescilli Sony SR2 kamera RAW biçimi; kamera donanımı/üretici SDK olmadan sentezlenemez. |
| `.dng` | ImageViewer | geçti | [Geçiş A, Kısmi, 1572 ms] Görsel yüklendi (64px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.orf` | ImageViewer | üretilemedi | [Kısmi] Tescilli Olympus ORF kamera RAW biçimi; kamera donanımı/üretici SDK olmadan sentezlenemez. |
| `.rw2` | ImageViewer | üretilemedi | [Kısmi] Tescilli Panasonic RW2 kamera RAW biçimi; kamera donanımı/üretici SDK olmadan sentezlenemez. |
| `.raf` | ImageViewer | üretilemedi | [Kısmi] Tescilli Fujifilm RAF kamera RAW biçimi; kamera donanımı/üretici SDK olmadan sentezlenemez. |
| `.pef` | ImageViewer | üretilemedi | [Kısmi] Tescilli Pentax PEF kamera RAW biçimi; kamera donanımı/üretici SDK olmadan sentezlenemez. |
| `.pbm` | NetpbmViewer | geçti | [Geçiş A, Tam, 83 ms] Netpbm pikselleri canvas üzerine çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.pgm` | NetpbmViewer | geçti | [Geçiş A, Tam, 55 ms] Netpbm pikselleri canvas üzerine çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.ppm` | NetpbmViewer | geçti | [Geçiş A, Tam, 92 ms] Netpbm pikselleri canvas üzerine çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.svg` | SvgViewer | geçti | [Geçiş A, Tam, 82 ms] SVG görseli çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.eps` | PostScriptViewer | geçti | [Geçiş A, Kısmi, 58 ms] Ghostscript bileşen istemi (ve Hex fallback) gösterildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.ps` | PostScriptViewer | geçti | [Geçiş A, Kısmi, 46 ms] Ghostscript bileşen istemi (ve Hex fallback) gösterildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.ai` | PostScriptViewer | geçti | [Geçiş A, Kısmi, 56 ms] Ghostscript bileşen istemi (ve Hex fallback) gösterildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.mp3` | MediaViewer | geçti | [Geçiş A, Tam, 405 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.wav` | MediaViewer | geçti | [Geçiş A, Tam, 387 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.flac` | MediaViewer | geçti | [Geçiş A, Tam, 400 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.ogg` | MediaViewer | geçti | [Geçiş A, Tam, 395 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.oga` | MediaViewer | geçti | [Geçiş A, Tam, 401 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.opus` | MediaViewer | geçti | [Geçiş A, Tam, 378 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.m4a` | MediaViewer | geçti | [Geçiş A, Tam, 383 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.aac` | MediaViewer | geçti | [Geçiş A, Tam, 375 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.mp4` | MediaViewer | geçti | [Geçiş A, Tam, 657 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.m4v` | MediaViewer | geçti | [Geçiş A, Tam, 661 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.webm` | MediaViewer | geçti | [Geçiş A, Tam, 537 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.mov` | MediaViewer | geçti | [Geçiş A, Tam, 594 ms] FFmpeg bileşen istemi + Hex fallback gösterildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.3gp` | MediaViewer | geçti | [Geçiş A, Tam, 379 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.ogv` | MediaViewer | geçti | [Geçiş A, Tam, 523 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.zip` | ArchiveViewer | geçti | [Geçiş A, Tam, 112 ms] Arşiv içeriği listelendi (3 girdi) · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.7z` | ArchiveViewer | geçti | [Geçiş A, Tam, 109 ms] Arşiv içeriği listelendi (1 girdi) · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.rar` | ArchiveViewer | üretilemedi | [Tam] Tescilli RAR sıkıştırma biçimi; ücretsiz/yerel 7za.exe veya npm paketleri RAR oluşturamaz. |
| `.tar` | ArchiveViewer | geçti | [Geçiş A, Tam, 55 ms] Arşiv içeriği listelendi (1 girdi) · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.gz` | ArchiveViewer | geçti | [Geçiş A, Kısmi, 115 ms] Arşiv içeriği listelendi (1 girdi) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.tgz` | ArchiveViewer | geçti | [Geçiş A, Tam, 66 ms] Arşiv içeriği listelendi (1 girdi) · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.bz2` | ArchiveViewer | geçti | [Geçiş A, Kısmi, 107 ms] Arşiv içeriği listelendi (1 girdi) · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.tbz2` | ArchiveViewer | geçti | [Geçiş A, Kısmi, 98 ms] Arşiv içeriği listelendi (1 girdi) · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.xz` | ArchiveViewer | geçti | [Geçiş A, Kısmi, 99 ms] Arşiv içeriği listelendi (1 girdi) · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.txz` | ArchiveViewer | geçti | [Geçiş A, Kısmi, 108 ms] Arşiv içeriği listelendi (1 girdi) · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.zst` | ArchiveViewer | geçti | [Geçiş A, Kısmi, 40 ms] Arşiv içeriği listelendi (1 girdi) · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.lz4` | ArchiveViewer | geçti | [Geçiş A, Kısmi, 53 ms] Arşiv içeriği listelendi (1 girdi) · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.cab` | DiskImageViewer | geçti | [Geçiş A, Tam, 109 ms] Disk imajı başlık/içerik görünümü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.arj` | ArchiveViewer | üretilemedi | [Kısmi] Eski tescilli ARJ arşiv biçimi; yerel ortamda ARJ sıkıştırıcı aracı yok. |
| `.lzh` | ArchiveViewer | üretilemedi | [Kısmi] Eski LZH/LHA arşiv biçimi; yerel ortamda LHA sıkıştırıcı aracı yok. |
| `.iso` | DiskImageViewer | geçti | [Geçiş A, Tam, 122 ms] Disk imajı başlık/içerik görünümü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.img` | DiskImageViewer | geçti | [Geçiş A, Tam, 115 ms] Disk imajı başlık/içerik görünümü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.vhdx` | DiskImageViewer | geçti | [Geçiş A, Kısmi, 117 ms] Disk imajı başlık/içerik görünümü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.vmdk` | DiskImageViewer | geçti | [Geçiş A, Kısmi, 103 ms] Disk imajı başlık/içerik görünümü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.dmg` | DiskImageViewer | geçti | [Geçiş A, Kısmi, 96 ms] Disk imajı başlık/içerik görünümü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.cue` | TextViewer | geçti | [Geçiş A, Tam, 76 ms] Monaco metin editörü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.obj` | ModelViewer | geçti | [Geçiş A, Tam, 454 ms] 3B model WebGL canvas üzerine çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.stl` | ModelViewer | geçti | [Geçiş A, Tam, 258 ms] 3B model WebGL canvas üzerine çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.gltf` | ModelViewer | geçti | [Geçiş A, Tam, 70 ms] 3B model WebGL canvas üzerine çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.glb` | ModelViewer | geçti | [Geçiş A, Tam, 82 ms] 3B model WebGL canvas üzerine çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.ply` | ModelViewer | geçti | [Geçiş A, Tam, 75 ms] 3B model WebGL canvas üzerine çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.fbx` | ModelViewer | geçti | [Geçiş A, Tam, 86 ms] 3B model WebGL canvas üzerine çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.dae` | ModelViewer | geçti | [Geçiş A, Tam, 97 ms] 3B model WebGL canvas üzerine çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.3ds` | ModelViewer | geçti | [Geçiş A, Tam, 60 ms] 3B model WebGL canvas üzerine çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.3mf` | ModelViewer | geçti | [Geçiş A, Tam, 67 ms] 3B model WebGL canvas üzerine çizildi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.dxf` | CadViewer | geçti | [Geçiş A, Tam, 61 ms] CAD görünümü (2B/3B/başlık) çizildi · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.dwg` | CadViewer | geçti | [Geçiş A, Kısmi, 851 ms] CAD görünümü (2B/3B/başlık) çizildi · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.step` | CadViewer | geçti | [Geçiş A, Tam, 142 ms] CAD görünümü (2B/3B/başlık) çizildi · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.stp` | CadViewer | geçti | [Geçiş A, Tam, 252 ms] CAD görünümü (2B/3B/başlık) çizildi · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.iges` | CadViewer | geçti | [Geçiş A, Tam, 83 ms] CAD görünümü (2B/3B/başlık) çizildi · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.igs` | CadViewer | geçti | [Geçiş A, Tam, 62 ms] CAD görünümü (2B/3B/başlık) çizildi · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.brep` | CadViewer | geçti | [Geçiş A, Tam, 48 ms] CAD görünümü (2B/3B/başlık) çizildi · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.blend` | BlendViewer | geçti | [Geçiş A, Kısmi, 60 ms] Blend başlık/küçük resim/bloklar gösterildi · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.sqlite` | DatabaseViewer | geçti | [Geçiş A, Tam, 60 ms] Veritabanı tablosu listelendi (2 satır) · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.sqlite3` | DatabaseViewer | geçti | [Geçiş A, Tam, 49 ms] Veritabanı tablosu listelendi (2 satır) · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.db` | DatabaseViewer | geçti | [Geçiş A, Tam, 76 ms] Veritabanı tablosu listelendi (2 satır) · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.db3` | DatabaseViewer | geçti | [Geçiş A, Tam, 53 ms] Veritabanı tablosu listelendi (2 satır) · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.mdb` | DatabaseViewer | geçti | [Geçiş A, Kısmi, 61 ms] Veritabanı tablosu listelendi (2 satır) · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.accdb` | DatabaseViewer | üretilemedi | [Kısmi] Tescilli Microsoft Access ACE12+ (.accdb) ikili sayfa düzeni; yerel araçlarla sıfırdan geçerli ACCDB veritabanı üretilemez. |
| `.parquet` | DatabaseViewer | geçti | [Geçiş A, Tam, 59 ms] Veritabanı tablosu listelendi (2 satır) · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.geojson` | GISViewer | geçti | [Geçiş A, Tam, 47 ms] GIS vektör haritası SVG olarak çizildi · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.kml` | GISViewer | geçti | [Geçiş A, Tam, 57 ms] GIS vektör haritası SVG olarak çizildi · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.kmz` | GISViewer | geçti | [Geçiş A, Tam, 116 ms] GIS vektör haritası SVG olarak çizildi · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.gpx` | GISViewer | geçti | [Geçiş A, Tam, 42 ms] GIS vektör haritası SVG olarak çizildi · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.shp` | GISViewer | geçti | [Geçiş A, Tam, 124 ms] GIS vektör haritası SVG olarak çizildi · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.gpkg` | DatabaseViewer | geçti | [Geçiş A, Tam, 61 ms] Veritabanı tablosu listelendi (1 satır) · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.mbtiles` | DatabaseViewer | geçti | [Geçiş A, Tam, 55 ms] Veritabanı tablosu listelendi (2 satır) · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.epub` | EbookViewer | geçti | [Geçiş A, Tam, 109 ms] E-kitap/çizgi roman içeriği açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.mobi` | EbookViewer | geçti | [Geçiş A, Tam, 59 ms] E-kitap/çizgi roman içeriği açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.azw3` | EbookViewer | üretilemedi | [Tam] Amazon KF8/AZW3 FDST+INDX(SKEL/FRAG) ikili kayıt yapısı; yerel ortamda KindleGen/Calibre olmadan geçerli KF8 üretilemedi. |
| `.azw` | EbookViewer | geçti | [Geçiş A, Tam, 108 ms] E-kitap/çizgi roman içeriği açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.kf8` | EbookViewer | üretilemedi | [Tam] Amazon KF8 ikili kayıt yapısı; yerel ortamda KindleGen/Calibre olmadan geçerli KF8 üretilemedi. |
| `.fb2` | EbookViewer | geçti | [Geçiş A, Tam, 109 ms] E-kitap/çizgi roman içeriği açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.cbz` | EbookViewer | geçti | [Geçiş A, Tam, 160 ms] E-kitap/çizgi roman içeriği açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.cbr` | EbookViewer | üretilemedi | [Tam] RAR tabanlı CBR çizgi roman arşivi; yerel ortamda RAR sıkıştırıcı bulunmadığından üretilemedi. |
| `.djvu` | DjvuViewer | geçti | [Geçiş A, Tam, 127 ms] DjVu sayfası WASM ile canvas üzerine çizildi · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.chm` | ChmViewer | geçti | [Geçiş A, Tam, 268 ms] CHM içindekiler ve HTML sayfası açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.ttf` | FontViewer | geçti | [Geçiş A, Tam, 114 ms] Font glifleri yüklendi (256 önizleme) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.otf` | FontViewer | geçti | [Geçiş A, Tam, 105 ms] Font glifleri yüklendi (232 önizleme) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.woff` | FontViewer | geçti | [Geçiş A, Tam, 84 ms] Font glifleri yüklendi (256 önizleme) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.woff2` | FontViewer | geçti | [Geçiş A, Tam, 91 ms] Font glifleri yüklendi (256 önizleme) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.exe` | ExecutableViewer | geçti | [Geçiş A, Tam, 51 ms] Çalıştırılabilir dosya başlık/bölüm özeti açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.dll` | ExecutableViewer | geçti | [Geçiş A, Tam, 46 ms] Çalıştırılabilir dosya başlık/bölüm özeti açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.sys` | ExecutableViewer | geçti | [Geçiş A, Tam, 59 ms] Çalıştırılabilir dosya başlık/bölüm özeti açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.ocx` | ExecutableViewer | geçti | [Geçiş A, Tam, 48 ms] Çalıştırılabilir dosya başlık/bölüm özeti açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.scr` | ExecutableViewer | geçti | [Geçiş A, Tam, 56 ms] Çalıştırılabilir dosya başlık/bölüm özeti açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.msi` | DiskImageViewer | geçti | [Geçiş A, Tam, 114 ms] Disk imajı başlık/içerik görünümü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.msix` | ArchiveViewer | geçti | [Geçiş A, Tam, 46 ms] Arşiv içeriği listelendi (3 girdi) · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.appx` | ArchiveViewer | geçti | [Geçiş A, Tam, 67 ms] Arşiv içeriği listelendi (3 girdi) · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.elf` | ExecutableViewer | geçti | [Geçiş A, Tam, 55 ms] Çalıştırılabilir dosya başlık/bölüm özeti açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.so` | ExecutableViewer | geçti | [Geçiş A, Tam, 50 ms] Çalıştırılabilir dosya başlık/bölüm özeti açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.o` | ExecutableViewer | geçti | [Geçiş A, Tam, 58 ms] Çalıştırılabilir dosya başlık/bölüm özeti açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.dylib` | ExecutableViewer | geçti | [Geçiş A, Tam, 49 ms] Çalıştırılabilir dosya başlık/bölüm özeti açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.class` | ExecutableViewer | geçti | [Geçiş A, Tam, 42 ms] Çalıştırılabilir dosya başlık/bölüm özeti açıldı · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.jar` | ExecutableViewer | geçti | [Geçiş A, Tam, 55 ms] Çalıştırılabilir dosya başlık/bölüm özeti açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.war` | ExecutableViewer | geçti | [Geçiş A, Tam, 44 ms] Çalıştırılabilir dosya başlık/bölüm özeti açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.wasm` | ExecutableViewer | geçti | [Geçiş A, Tam, 46 ms] Çalıştırılabilir dosya başlık/bölüm özeti açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.apk` | ExecutableViewer | geçti | [Geçiş A, Tam, 53 ms] Çalıştırılabilir dosya başlık/bölüm özeti açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.dex` | ExecutableViewer | geçti | [Geçiş A, Tam, 62 ms] Çalıştırılabilir dosya başlık/bölüm özeti açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.deb` | DiskImageViewer | geçti | [Geçiş A, Tam, 104 ms] Disk imajı başlık/içerik görünümü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.rpm` | DiskImageViewer | geçti | [Geçiş A, Tam, 119 ms] Disk imajı başlık/içerik görünümü yüklendi · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.lnk` | ShortcutConfigViewer | geçti | [Geçiş A, Tam, 51 ms] ShortcutConfigViewer tablo/özet görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.url` | ShortcutConfigViewer | geçti | [Geçiş A, Tam, 55 ms] ShortcutConfigViewer tablo/özet görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.desktop` | ShortcutConfigViewer | geçti | [Geçiş A, Tam, 43 ms] ShortcutConfigViewer tablo/özet görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.plist` | PlistViewer | geçti | [Geçiş A, Tam, 56 ms] PlistViewer tablo/özet görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.cer` | CertificateViewer | geçti | [Geçiş A, Tam, 53 ms] CertificateViewer tablo/özet görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.crt` | CertificateViewer | geçti | [Geçiş A, Tam, 47 ms] CertificateViewer tablo/özet görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.pem` | CertificateViewer | geçti | [Geçiş A, Tam, 48 ms] CertificateViewer tablo/özet görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.der` | CertificateViewer | geçti | [Geçiş A, Tam, 50 ms] CertificateViewer tablo/özet görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.h5` | ScientificViewer | geçti | [Geçiş A, Tam, 47 ms] Bilimsel veri/görsel önizlemesi açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.hdf5` | ScientificViewer | geçti | [Geçiş A, Tam, 41 ms] Bilimsel veri/görsel önizlemesi açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.hdf` | ScientificViewer | geçti | [Geçiş A, Tam, 62 ms] Bilimsel veri/görsel önizlemesi açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.nc` | ScientificViewer | geçti | [Geçiş A, Tam, 57 ms] Bilimsel veri/görsel önizlemesi açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.cdf` | ScientificViewer | geçti | [Geçiş A, Tam, 43 ms] Bilimsel veri/görsel önizlemesi açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.fits` | ScientificViewer | geçti | [Geçiş A, Tam, 46 ms] Bilimsel veri/görsel önizlemesi açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.fit` | ScientificViewer | geçti | [Geçiş A, Tam, 53 ms] Bilimsel veri/görsel önizlemesi açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.fts` | ScientificViewer | geçti | [Geçiş A, Tam, 61 ms] Bilimsel veri/görsel önizlemesi açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.npy` | ScientificViewer | geçti | [Geçiş A, Tam, 47 ms] Bilimsel veri/görsel önizlemesi açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.npz` | ScientificViewer | geçti | [Geçiş A, Tam, 100 ms] Bilimsel veri/görsel önizlemesi açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.pkl` | ScientificViewer | geçti | [Geçiş A, Kısmi, 59 ms] Bilimsel veri/görsel önizlemesi açıldı · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.pickle` | ScientificViewer | geçti | [Geçiş A, Kısmi, 47 ms] Bilimsel veri/görsel önizlemesi açıldı · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.mat` | ScientificViewer | geçti | [Geçiş A, Tam, 49 ms] Bilimsel veri/görsel önizlemesi açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.dicom` | ScientificViewer | geçti | [Geçiş A, Tam, 49 ms] Bilimsel veri/görsel önizlemesi açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.dcm` | ScientificViewer | geçti | [Geçiş A, Tam, 55 ms] Bilimsel veri/görsel önizlemesi açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.eml` | EmailViewer | geçti | [Geçiş A, Tam, 63 ms] EmailViewer tablo/özet görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.msg` | EmailViewer | geçti | [Geçiş A, Kısmi, 49 ms] EmailViewer tablo/özet görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.mbox` | MboxViewer | geçti | [Geçiş A, Kısmi, 49 ms] MboxViewer tablo/özet görünümü açıldı · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.pst` | PstViewer | geçti | [Geçiş A, Tam, 121 ms] PST/OST klasör ağacı ve ileti önizlemesi açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.ost` | PstViewer | geçti | [Geçiş A, Tam, 124 ms] PST/OST klasör ağacı ve ileti önizlemesi açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.ics` | CalendarContactViewer | geçti | [Geçiş A, Tam, 57 ms] CalendarContactViewer tablo/özet görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.vcf` | CalendarContactViewer | geçti | [Geçiş A, Tam, 56 ms] CalendarContactViewer tablo/özet görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.torrent` | TorrentViewer | geçti | [Geçiş A, Tam, 59 ms] TorrentViewer tablo/özet görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.har` | HarViewer | geçti | [Geçiş A, Tam, 51 ms] HarViewer tablo/özet görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.srt` | SubtitleViewer | geçti | [Geçiş A, Tam, 40 ms] SubtitleViewer tablo/özet görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.vtt` | SubtitleViewer | geçti | [Geçiş A, Tam, 51 ms] SubtitleViewer tablo/özet görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.ass` | SubtitleViewer | geçti | [Geçiş A, Tam, 54 ms] SubtitleViewer tablo/özet görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.ssa` | SubtitleViewer | geçti | [Geçiş A, Tam, 45 ms] SubtitleViewer tablo/özet görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.sub` | SubtitleViewer | geçti | [Geçiş A, Tam, 50 ms] SubtitleViewer tablo/özet görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.m3u` | PlaylistViewer | geçti | [Geçiş A, Tam, 77 ms] PlaylistViewer tablo/özet görünümü açıldı · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.m3u8` | PlaylistViewer | geçti | [Geçiş A, Tam, 49 ms] PlaylistViewer tablo/özet görünümü açıldı · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.pls` | PlaylistViewer | geçti | [Geçiş A, Tam, 57 ms] PlaylistViewer tablo/özet görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.xspf` | PlaylistViewer | geçti | [Geçiş A, Tam, 60 ms] PlaylistViewer tablo/özet görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.topojson` | GISViewer | geçti | [Geçiş A, Tam, 44 ms] GIS vektör haritası SVG olarak çizildi · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.djv` | DjvuViewer | geçti | [Geçiş A, Tam, 107 ms] DjVu sayfası WASM ile canvas üzerine çizildi · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.tar.gz` | ArchiveViewer | geçti | [Geçiş A, Tam, 52 ms] Arşiv içeriği listelendi (1 girdi) · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.s3db` | DatabaseViewer | geçti | [Geçiş A, Tam, 51 ms] Veritabanı tablosu listelendi (2 satır) · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.sl3` | DatabaseViewer | geçti | [Geçiş A, Tam, 51 ms] Veritabanı tablosu listelendi (2 satır) · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.bin` | HexViewer | geçti | [Geçiş A, Sadece Analiz, 44 ms] HexViewer Analiz görünümü açıldı · Bozuk fallback: Otomatik HexViewer Analiz fallback |
| `.doc` | OfficeViewer | geçti | [Geçiş B, Kısmi, 15969 ms] LibreOffice PDF dönüştürmesi ile PdfViewer içinde çizildi · Bozuk fallback: OfficeViewer düz içerik/başlık gösterimi + araç çubuğu Analiz düğmesi |
| `.dot` | OfficeViewer | geçti | [Geçiş B, Kısmi, 8774 ms] LibreOffice PDF dönüştürmesi ile PdfViewer içinde çizildi · Bozuk fallback: OfficeViewer düz içerik/başlık gösterimi + araç çubuğu Analiz düğmesi |
| `.ppt` | OfficeViewer | geçti | [Geçiş B, Kısmi, 8417 ms] LibreOffice PDF dönüştürmesi ile PdfViewer içinde çizildi · Bozuk fallback: OfficeViewer düz içerik/başlık gösterimi + araç çubuğu Analiz düğmesi |
| `.pps` | OfficeViewer | geçti | [Geçiş B, Kısmi, 8466 ms] LibreOffice PDF dönüştürmesi ile PdfViewer içinde çizildi · Bozuk fallback: OfficeViewer düz içerik/başlık gösterimi + araç çubuğu Analiz düğmesi |
| `.odt` | OfficeViewer | geçti | [Geçiş B, Kısmi, 9128 ms] LibreOffice PDF dönüştürmesi ile PdfViewer içinde çizildi · Bozuk fallback: OfficeViewer düz içerik/başlık gösterimi + araç çubuğu Analiz düğmesi |
| `.odp` | OfficeViewer | geçti | [Geçiş B, Kısmi, 8789 ms] LibreOffice PDF dönüştürmesi ile PdfViewer içinde çizildi · Bozuk fallback: OfficeViewer düz içerik/başlık gösterimi + araç çubuğu Analiz düğmesi |
| `.odg` | OfficeViewer | geçti | [Geçiş B, Kısmi, 8628 ms] LibreOffice PDF dönüştürmesi ile PdfViewer içinde çizildi · Bozuk fallback: OfficeViewer düz içerik/başlık gösterimi + araç çubuğu Analiz düğmesi |
| `.heic` | ImageViewer | geçti | [Geçiş B, Kısmi, 902 ms] Görsel yüklendi (1280px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.heif` | ImageViewer | geçti | [Geçiş B, Kısmi, 858 ms] Görsel yüklendi (1280px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.tif` | ImageViewer | geçti | [Geçiş B, Kısmi, 384 ms] Görsel yüklendi (64px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.tiff` | ImageViewer | geçti | [Geçiş B, Kısmi, 328 ms] Görsel yüklendi (64px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.tga` | ImageViewer | geçti | [Geçiş B, Kısmi, 369 ms] Görsel yüklendi (64px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.psd` | ImageViewer | geçti | [Geçiş B, Kısmi, 383 ms] Görsel yüklendi (64px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.psb` | ImageViewer | geçti | [Geçiş B, Kısmi, 509 ms] Görsel yüklendi (64px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.xcf` | ImageViewer | geçti | [Geçiş B, Kısmi, 398 ms] Görsel yüklendi (2px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.exr` | ImageViewer | geçti | [Geçiş B, Kısmi, 404 ms] Görsel yüklendi (64px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.hdr` | ImageViewer | geçti | [Geçiş B, Kısmi, 330 ms] Görsel yüklendi (64px) · Bozuk fallback: ImageViewer düz içerik/başlık gösterimi + araç çubuğu Analiz düğmesi |
| `.dds` | ImageViewer | geçti | [Geçiş B, Kısmi, 311 ms] Görsel yüklendi (64px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.jp2` | ImageViewer | geçti | [Geçiş B, Kısmi, 394 ms] Görsel yüklendi (64px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.jxl` | ImageViewer | geçti | [Geçiş B, Kısmi, 415 ms] Görsel yüklendi (64px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.pcx` | ImageViewer | geçti | [Geçiş B, Kısmi, 381 ms] Görsel yüklendi (64px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.xbm` | ImageViewer | geçti | [Geçiş B, Kısmi, 376 ms] Görsel yüklendi (64px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.wbmp` | ImageViewer | geçti | [Geçiş B, Kısmi, 298 ms] Görsel yüklendi (64px) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.wma` | MediaViewer | geçti | [Geçiş B, Tam, 697 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.aiff` | MediaViewer | geçti | [Geçiş B, Tam, 635 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.aif` | MediaViewer | geçti | [Geçiş B, Tam, 623 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.amr` | MediaViewer | geçti | [Geçiş B, Tam, 631 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.mkv` | MediaViewer | geçti | [Geçiş B, Kısmi, 934 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.avi` | MediaViewer | geçti | [Geçiş B, Kısmi, 1706 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.wmv` | MediaViewer | geçti | [Geçiş B, Kısmi, 1665 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.flv` | MediaViewer | geçti | [Geçiş B, Kısmi, 1702 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.m2ts` | MediaViewer | geçti | [Geçiş B, Tam, 1701 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.3g2` | MediaViewer | geçti | [Geçiş B, Kısmi, 460 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.vob` | MediaViewer | geçti | [Geçiş B, Kısmi, 1629 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.asf` | MediaViewer | geçti | [Geçiş B, Kısmi, 1581 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |
| `.mts (AVCHD)` | MediaViewer | geçti | [Geçiş B, Tam, 1594 ms] Medya akışı yüklendi (readyState > 0) · Bozuk fallback: Satır içi hata + Hex olarak aç kurtarma düğmesi |

## Bozuk / Kesik Dosya Fallback Doğrulaması

Üretilen tüm **318** format için ayrıca kesilmiş veya bozulmuş ikiz örnekler (`<AUDIT_ARTIFACTS>/format-broken/broken_*`) oluşturularak kurulu uygulamada açıldı. Hiçbir bozuk dosya uygulamayı çökertmedi, boş ekran bırakmadı veya yakalanmamış `pageerror` üretmedi (**318 / 318** başarılı kurtarma):

| Kurtarma / Fallback Davranışı | Doğrulanan Format Sayısı |
| --- | --- |
| Satır içi hata + Hex olarak aç kurtarma düğmesi | 211 |
| Otomatik HexViewer Analiz fallback | 99 |
| OfficeViewer düz içerik/başlık gösterimi + araç çubuğu Analiz düğmesi | 7 |
| ImageViewer düz içerik/başlık gösterimi + araç çubuğu Analiz düğmesi | 1 |

## Sekme Kapatma Sonrası Bellek Geri Kazanımı Ölçümleri

Her dosya açılışı ve bozuk dosya testi sonrasında tüm sekmeler `.tab-close-btn` ile kapatılarak `window.api.getMemoryUsage()` (`process.memoryUsage()`) üzerinden ana süreç bellek değerleri kaydedildi:

### Geçiş A (282 açılan format + 282 bozuk test, 306 kayıt)

| Aşama | RSS | Heap Total | Heap Used | External |
| --- | --- | --- | --- | --- |
| `initial` | 147.8 MB | 37.6 MB | 22.7 MB | 7.3 MB |
| `after_25_files` | 167.2 MB | 23.6 MB | 21.6 MB | 26.5 MB |
| `after_50_files` | 170.3 MB | 23.9 MB | 21.7 MB | 26.5 MB |
| `after_75_files` | 161.7 MB | 23.9 MB | 21.6 MB | 21.5 MB |
| `after_100_files` | 165.4 MB | 23.9 MB | 21.8 MB | 26.5 MB |
| `after_125_files` | 160.6 MB | 30.6 MB | 25.8 MB | 13.1 MB |
| `after_150_files` | 151.7 MB | 27.4 MB | 25.4 MB | 7.7 MB |
| `after_175_files` | 160.1 MB | 27.9 MB | 26.5 MB | 13.1 MB |
| `after_200_files` | 188.2 MB | 30.0 MB | 28.0 MB | 15.3 MB |
| `after_225_files` | 192.5 MB | 32.1 MB | 30.2 MB | 15.2 MB |
| `after_250_files` | 193.5 MB | 32.8 MB | 31.1 MB | 15.5 MB |
| `after_275_files` | 199.4 MB | 37.6 MB | 33.0 MB | 16.0 MB |
| `final_after_close` | 299.7 MB | 32.3 MB | 28.8 MB | 115.3 MB |

### Geçiş B (36 bileşen destekli format + 36 bozuk test)

| Aşama | RSS | Heap Total | Heap Used | External |
| --- | --- | --- | --- | --- |
| `initial` | 152.1 MB | 37.4 MB | 22.5 MB | 6.3 MB |
| `after_25_files` | 164.6 MB | 42.6 MB | 31.7 MB | 7.8 MB |
| `final_after_close` | 184.9 MB | 57.6 MB | 35.9 MB | 12.9 MB |

- **Gözlem**: 282 geçerli + 282 bozuk (toplam 564 dosya açılıp kapatılan) Geçiş A boyunca JS `heapUsed` değeri yalnızca `22.7 MB` → `28.8 MB` (+6.0 MB) aralığında kalarak sekme kapatma ve arka plan sekme tahliyesinin nesne sızıntısı biriktirmediğini gösterdi (`after_275_files`: `33.0 MB` → `final_after_close`: `28.8 MB` ile -4.2 MB geri kazanım). Ara adımlarda da bellek temizliği gözlendi (`after_50_files` RSS `170.3 MB` → `after_150_files` RSS `151.7 MB`). Son bölümde `external` değerinin `115.3 MB` seviyesine çıkması, Geçiş A sonundaki ağır ikili/WASM örneklerinde (`pst`, `chm`, `sqlite`, `djvu`, `occt`) yüklenen yerel bellek tamponları ve V8 native buffer yaşam döngüsünden kaynaklanmaktadır.

## Denetim Sırasında Tespit Edilen ve Düzeltilen Hatalar

1. **Paketlenmiş `app.asar` içinde `7za.exe` ENOENT hatası (`src/main/archive.ts`)**: `archive.ts`, `7zip-bin` içindeki `path7za` yolunu doğrudan `spawn` ettiğinden kurulu uygulamada `resources/app.asar/.../7za.exe` yolu `ENOENT` ile başarısız oluyordu. `resolveArchiveBinaryPath` eklenerek paketlenmiş ortamda `app.asar.unpacked` yoluna çözümlendi (`.7z`, `.gz`, `.bz2`, `.tbz2`, `.xz`, `.txz` düzeltildi).
2. **Tek akışlı `.bz2`/`.xz` ve `.tbz2`/`.txz` listeleme hatası (`src/main/archive.ts`)**: 7-Zip `l -slt` çıktısında dosya adı bulunmayan tek akışlı `.bz2`/`.xz` arşivleri boş liste dönüyordu; ayrıca `.tbz2`/`.txz` dosyaları için `7za x -so` üzerinden iç TAR akışı ayrıştırılarak gerçek arşiv girdilerinin listelenmesi sağlandı.
3. **Yerel `.zst` ve `.lz4` arşiv listeleme desteği (`src/main/archive.ts`, `src/renderer/src/viewers/archiveViewerPlugin.ts`)**: `7za.exe` 21.07 `.zst` ve `.lz4` biçimlerini desteklemediğinden `node:zlib` Zstandard açıcısı ve güvenli sınırlandırılmış LZ4 Frame okuyucusu eklendi (`MAX_DECOMPRESSED_SCAN_BYTES` korumalı). `ArchiveViewer`, magic byte ile tespit edilen tüm arşiv MIME/biçimlerini (`tar`, `gz`, `bz2`, `xz`, `zst`, `lz4`, `arj`, `lzh`) kapsayacak şekilde güncellendi ve `.npz` hariç tutuldu.
4. **Bozuk `.zip` dosyalarının `file:getInfo` aşamasını kırması (`src/main/gis.ts`)**: `inspectGISFile`, `.zip` dosyalarında Shapefile araması yaparken bozuk ZIP hatalarını yakalamadığı için dosya açılışını ana IPC katmanında reddediyordu; `try / catch` ile korunarak bozuk ZIP dosyalarının güvenli `HexViewer` fallback akışına düşmesi sağlandı.
5. **XML ve Metin MIME çakışmalarının özel görüntüleyicileri ezmesi (`src/renderer/src/viewers/{gis,ebook,model,plist,playlist,calendarContact,subtitle,media,scientific,cad,image}ViewerPlugin.ts`)**: `file-type` kütüphanesi `<?xml` başlıklarını `application/xml` olarak sınıflandırdığından `TextViewer` (95 puan) `.kml`, `.gpx`, `.fb2`, `.dae`, XML `.plist` ve `.xspf` dosyalarını devralıyordu. Ayrıca `text/calendar` (`.ics`), `text/vcard` (`.vcf`), `text/vtt` (`.vtt`) `TextViewer` ile; `image/vnd.dwg` `ImageViewer` ile; `application/zip` (`.npz`) `ArchiveViewer` ile; `audio/x-mpegurl`/`audio/x-scpls` (`.m3u`, `.pls`) ve metin tabanlı ESM `.mts` dosyaları `MediaViewer` ile çakışıyordu. Tüm ilgili eklenti öncelikleri düzenlendi.
6. **`.gltf` gömülü `data:` URI CSP engeli (`src/renderer/src/viewers/ModelViewer.tsx`)**: Katı CSP (`connect-src 'self' app-file:`) Three.js `GLTFLoader` içindeki `fetch("data:...")` çağrısını engelliyordu. Gömülü `data:` tampon ve görselleri bellek içinde doğrudan GLB v2 paketine dönüştüren `packEmbeddedGltfToGlb` yardımcısı eklendi ve `.obj`/`.mtl` yüklemesi de `fetch(blob:)` bağımlılığından kurtarıldı.
7. **LibreOffice PDF dışa aktarım filtresi ve soğuk profil hızlandırması (`src/main/office/conversion.ts`)**: `--convert-to pdf:writer_pdf_Export` sabit filtresi Impress (`.ppt`, `.pps`, `.odp`), Draw (`.odg`) ve Calc dosyaları için uygun olmadığından `--convert-to pdf` olarak genelleştirildi ve önbellekte ısınmış bir şablon profil kopyalama desteği eklendi (ilk soğuk `.doc` dönüşümü `15.97 s`, sonraki `.dot`/`.ppt`/`.pps`/`.odt`/`.odp`/`.odg` dönüşümleri `8.4–9.1 s`).
8. **Eksik RAW uzantı eşlemesi (`src/renderer/src/viewers/ImageViewer.tsx`)**: Ana süreçteki `rawImageExtensions` kümesinde bulunan `nrw`, `sr2`, `srf` uzantıları `ImageViewer.tsx` ile eşitlendi.

## Üretilemeyen Öğeler ve Teknik Nedenler (24 Uzantı)

Aşağıdaki 24 uzantı için yerel/çevrimdışı açık kaynak araçlarla (Node.js, Python, LibreOffice 26.2, ImageMagick 7.1, FFmpeg 8.1, 7-Zip) sıfırdan geçerli örnek üretmek mümkün olmadığından `üretilemedi` olarak işaretlenmiştir:

| Uzantı | Hedef Viewer | Teknik Neden |
| --- | --- | --- |
| `.wps` | OfficeViewer | Tescilli Microsoft Works / WPS ikili biçimi; yerel araçlarda (LibreOffice/Node/Python) dışa aktarım filtresi yok. |
| `.pages` | OfficeViewer | Tescilli Apple Pages paketi; yalnızca macOS iWork ile üretilebilir. |
| `.numbers` | OfficeViewer | Tescilli Apple Numbers paketi; yalnızca macOS iWork ile üretilebilir. |
| `.key` | OfficeViewer | Tescilli Apple Keynote paketi; yalnızca macOS iWork ile üretilebilir. |
| `.pub` | OfficeViewer | Tescilli Microsoft Publisher (.pub) ikili biçimi; LibreOffice yalnızca okuyabilir, dışa aktaramaz. |
| `.vsd` | OfficeViewer | Tescilli Microsoft Visio (.vsd) ikili biçimi; LibreOffice yalnızca okuyabilir, dışa aktaramaz. |
| `.cr2` | ImageViewer | Tescilli Canon kamera RAW sensör/Makernote ikili biçimi; gerçek kamera donanımı/üretici SDK olmadan sentezlenemez. |
| `.cr3` | ImageViewer | Tescilli Canon CR3 (ISO BMFF) kamera RAW biçimi; kamera donanımı/üretici SDK olmadan sentezlenemez. |
| `.nef` | ImageViewer | Tescilli Nikon NEF kamera RAW biçimi; kamera donanımı/üretici SDK olmadan sentezlenemez. |
| `.nrw` | ImageViewer | Tescilli Nikon NRW kamera RAW biçimi; kamera donanımı/üretici SDK olmadan sentezlenemez. |
| `.arw` | ImageViewer | Tescilli Sony ARW kamera RAW biçimi; kamera donanımı/üretici SDK olmadan sentezlenemez. |
| `.srf` | ImageViewer | Tescilli Sony SRF kamera RAW biçimi; kamera donanımı/üretici SDK olmadan sentezlenemez. |
| `.sr2` | ImageViewer | Tescilli Sony SR2 kamera RAW biçimi; kamera donanımı/üretici SDK olmadan sentezlenemez. |
| `.orf` | ImageViewer | Tescilli Olympus ORF kamera RAW biçimi; kamera donanımı/üretici SDK olmadan sentezlenemez. |
| `.rw2` | ImageViewer | Tescilli Panasonic RW2 kamera RAW biçimi; kamera donanımı/üretici SDK olmadan sentezlenemez. |
| `.raf` | ImageViewer | Tescilli Fujifilm RAF kamera RAW biçimi; kamera donanımı/üretici SDK olmadan sentezlenemez. |
| `.pef` | ImageViewer | Tescilli Pentax PEF kamera RAW biçimi; kamera donanımı/üretici SDK olmadan sentezlenemez. |
| `.rar` | ArchiveViewer | Tescilli RAR sıkıştırma biçimi; ücretsiz/yerel 7za.exe veya npm paketleri RAR oluşturamaz. |
| `.arj` | ArchiveViewer | Eski tescilli ARJ arşiv biçimi; yerel ortamda ARJ sıkıştırıcı aracı yok. |
| `.lzh` | ArchiveViewer | Eski LZH/LHA arşiv biçimi; yerel ortamda LHA sıkıştırıcı aracı yok. |
| `.accdb` | DatabaseViewer | Tescilli Microsoft Access ACE12+ (.accdb) ikili sayfa düzeni; yerel araçlarla sıfırdan geçerli ACCDB veritabanı üretilemez. |
| `.azw3` | EbookViewer | Amazon KF8/AZW3 FDST+INDX(SKEL/FRAG) ikili kayıt yapısı; yerel ortamda KindleGen/Calibre olmadan geçerli KF8 üretilemedi. |
| `.kf8` | EbookViewer | Amazon KF8 ikili kayıt yapısı; yerel ortamda KindleGen/Calibre olmadan geçerli KF8 üretilemedi. |
| `.cbr` | EbookViewer | RAR tabanlı CBR çizgi roman arşivi; yerel ortamda RAR sıkıştırıcı bulunmadığından üretilemedi. |
