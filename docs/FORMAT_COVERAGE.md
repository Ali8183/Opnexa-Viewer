# Format Kapsam Matrisi (`FORMAT_COVERAGE.md`)

Bu belge `npm run coverage:report` (`scripts/coverage-report.ts`) tarafından görüntüleyici kayıt defteri (`src/renderer/src/viewers/registry.ts`) taranarak otomatik üretilir.

## Özet

| Kapsam Düzeyi | Uzantı Sayısı | Oran | Açıklama |
| --- | ---: | ---: | --- |
| **Tam** | 250 | %65.3 | Yerleşik özel görüntüleyici ile doğrudan açılır |
| **Kısmi** | 78 | %20.4 | Başlık/metadata önizleme veya isteğe bağlı bileşen (LibreOffice, ImageMagick, Ghostscript, ffmpeg) ile açılır |
| **Sadece Analiz** | 55 | %14.4 | Özel görüntüleyici yok; HexViewer + strings + entropi + ExifTool/magic incelemesine düşer |
| **Toplam Referans Uzantı** | **383** | **%100.0** | 12 kategori üzerinden taranan yaygın uzantılar |

## Kategori Özeti

| Kategori | Toplam | Tam | Kısmi | Sadece Analiz |
| --- | ---: | ---: | ---: | ---: |
| Metin & Kod | 110 | 109 | 1 | 0 |
| Belge & Ofis | 30 | 9 | 17 | 4 |
| Görsel & RAW | 45 | 14 | 28 | 3 |
| Vektör & Baskı | 12 | 1 | 3 | 8 |
| Ses & Video | 29 | 19 | 7 | 3 |
| Arşiv & Disk İmajı | 26 | 9 | 12 | 5 |
| 3B Model & CAD | 25 | 10 | 6 | 9 |
| Veritabanı & GIS | 15 | 12 | 0 | 3 |
| E-Kitap & Font | 15 | 12 | 0 | 3 |
| Çalıştırılabilir & Sistem | 35 | 28 | 0 | 7 |
| Bilimsel & Veri | 21 | 13 | 2 | 6 |
| E-posta / Ağ / Medya Yardımcıları | 20 | 14 | 2 | 4 |

## Yalnızca Hex / Analiz Seviyesinde Kalan Yaygın Uzantılar

- `.one` (Belge & Ofis)
- `.vsdx` (Belge & Ofis)
- `.oxps` (Belge & Ofis)
- `.xps` (Belge & Ofis)
- `.x3f` (Görsel & RAW)
- `.raw` (Görsel & RAW)
- `.qoi` (Görsel & RAW)
- `.svgz` (Vektör & Baskı)
- `.cdr` (Vektör & Baskı)
- `.wmf` (Vektör & Baskı)
- `.emf` (Vektör & Baskı)
- `.sketch` (Vektör & Baskı)
- `.fig` (Vektör & Baskı)
- `.xd` (Vektör & Baskı)
- `.indd` (Vektör & Baskı)
- `.mid` (Ses & Video)
- `.midi` (Ses & Video)
- `.rmvb` (Ses & Video)
- `.vdi` (Arşiv & Disk İmajı)
- `.qcow2` (Arşiv & Disk İmajı)
- `.udf` (Arşiv & Disk İmajı)
- `.nrg` (Arşiv & Disk İmajı)
- `.bin` (Arşiv & Disk İmajı)
- `.amf` (3B Model & CAD)
- `.brp` (3B Model & CAD)
- `.blend` (3B Model & CAD)
- `.max` (3B Model & CAD)
- `.c4d` (3B Model & CAD)
- `.ma` (3B Model & CAD)
- `.mb` (3B Model & CAD)
- `.usd` (3B Model & CAD)
- `.usdz` (3B Model & CAD)
- `.mdb` (Veritabanı & GIS)
- `.accdb` (Veritabanı & GIS)
- `.dbf` (Veritabanı & GIS)
- `.djvu` (E-Kitap & Font)
- `.chm` (E-Kitap & Font)
- `.eot` (E-Kitap & Font)
- `.a` (Çalıştırılabilir & Sistem)
- `.p12` (Çalıştırılabilir & Sistem)
- `.pfx` (Çalıştırılabilir & Sistem)
- `.csr` (Çalıştırılabilir & Sistem)
- `.evtx` (Çalıştırılabilir & Sistem)
- `.dmp` (Çalıştırılabilir & Sistem)
- `.pdb` (Çalıştırılabilir & Sistem)
- `.feather` (Bilimsel & Veri)
- `.arrow` (Bilimsel & Veri)
- `.rds` (Bilimsel & Veri)
- `.rdata` (Bilimsel & Veri)
- `.sav` (Bilimsel & Veri)
- `.dta` (Bilimsel & Veri)
- `.pst` (E-posta / Ağ / Medya Yardımcıları)
- `.ost` (E-posta / Ağ / Medya Yardımcıları)
- `.pcap` (E-posta / Ağ / Medya Yardımcıları)
- `.pcapng` (E-posta / Ağ / Medya Yardımcıları)

## Metin & Kod

| Uzantı | Kapsam | Görüntüleyici | Not |
| --- | --- | --- | --- |
| `.txt` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.md` | Tam | MarkdownViewer (`markdown`) | MarkdownViewer eklentisi ile doğrudan görüntüleme |
| `.markdown` | Tam | MarkdownViewer (`markdown`) | MarkdownViewer eklentisi ile doğrudan görüntüleme |
| `.html` | Tam | HtmlPreviewViewer (`html-preview`) | HtmlPreviewViewer eklentisi ile doğrudan görüntüleme |
| `.htm` | Tam | HtmlPreviewViewer (`html-preview`) | HtmlPreviewViewer eklentisi ile doğrudan görüntüleme |
| `.css` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.scss` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.sass` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.less` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.js` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.mjs` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.cjs` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.jsx` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.ts` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.mts` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.cts` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.tsx` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.json` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.jsonc` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.json5` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.jsonl` | Tam | JsonlViewer (`jsonl`) | JsonlViewer eklentisi ile doğrudan görüntüleme |
| `.ndjson` | Tam | JsonlViewer (`jsonl`) | JsonlViewer eklentisi ile doğrudan görüntüleme |
| `.xml` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.xsd` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.xsl` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.xslt` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.yaml` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.yml` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.toml` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.ini` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.cfg` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.conf` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.env` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.properties` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.csv` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.tsv` | Tam | OfficeViewer (`office`) | OfficeViewer eklentisi ile doğrudan görüntüleme |
| `.log` | Tam | LogViewer (`log`) | LogViewer eklentisi ile doğrudan görüntüleme |
| `.diff` | Tam | DiffViewer (`diff`) | DiffViewer eklentisi ile doğrudan görüntüleme |
| `.patch` | Tam | DiffViewer (`diff`) | DiffViewer eklentisi ile doğrudan görüntüleme |
| `.sql` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.py` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.pyw` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.ipynb` | Tam | NotebookViewer (`notebook`) | NotebookViewer eklentisi ile doğrudan görüntüleme |
| `.rb` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.php` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.java` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.kt` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.kts` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.scala` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.go` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.rs` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.c` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.h` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.cpp` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.hpp` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.cc` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.hh` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.cs` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.fs` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.swift` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.m` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.mm` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.r` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.lua` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.pl` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.pm` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.sh` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.bash` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.zsh` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.fish` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.ps1` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.psm1` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.bat` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.cmd` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.vbs` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.awk` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.sed` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.vim` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.dart` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.ex` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.exs` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.erl` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.hrl` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.hs` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.clj` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.cljs` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.elm` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.zig` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.nim` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.v` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.sv` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.vhd` | Kısmi | DiskImageViewer (`disk-image`) | VHD altbilgi/başlık analizi |
| `.vhdl` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.asm` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.s` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.graphql` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.gql` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.proto` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.tf` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.tfvars` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.hcl` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.dockerfile` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.makefile` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.cmake` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.gradle` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.rst` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.adoc` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.tex` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.bib` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.reg` | Tam | ShortcutConfigViewer (`shortcut-config`) | ShortcutConfigViewer eklentisi ile doğrudan görüntüleme |

## Belge & Ofis

| Uzantı | Kapsam | Görüntüleyici | Not |
| --- | --- | --- | --- |
| `.pdf` | Tam | PdfViewer (`pdf`) | PdfViewer eklentisi ile doğrudan görüntüleme |
| `.docx` | Tam | OfficeViewer (`office`) | OfficeViewer eklentisi ile doğrudan görüntüleme |
| `.docm` | Tam | OfficeViewer (`office`) | OfficeViewer eklentisi ile doğrudan görüntüleme |
| `.dotx` | Tam | OfficeViewer (`office`) | OfficeViewer eklentisi ile doğrudan görüntüleme |
| `.xlsx` | Tam | OfficeViewer (`office`) | OfficeViewer eklentisi ile doğrudan görüntüleme |
| `.xlsm` | Tam | OfficeViewer (`office`) | OfficeViewer eklentisi ile doğrudan görüntüleme |
| `.xlsb` | Tam | OfficeViewer (`office`) | OfficeViewer eklentisi ile doğrudan görüntüleme |
| `.pptx` | Tam | OfficeViewer (`office`) | OfficeViewer eklentisi ile doğrudan görüntüleme |
| `.pptm` | Tam | OfficeViewer (`office`) | OfficeViewer eklentisi ile doğrudan görüntüleme |
| `.doc` | Kısmi | OfficeViewer (`office`) | LibreOffice isteğe bağlı bileşeni ile PDF dönüştürme + Hex fallback |
| `.dot` | Kısmi | OfficeViewer (`office`) | LibreOffice isteğe bağlı bileşeni ile PDF dönüştürme + Hex fallback |
| `.xls` | Kısmi | OfficeViewer (`office`) | SheetJS / LibreOffice isteğe bağlı bileşeni ile önizleme |
| `.xlt` | Kısmi | OfficeViewer (`office`) | SheetJS / LibreOffice isteğe bağlı bileşeni ile önizleme |
| `.ppt` | Kısmi | OfficeViewer (`office`) | LibreOffice isteğe bağlı bileşeni ile PDF dönüştürme + Hex fallback |
| `.pps` | Kısmi | OfficeViewer (`office`) | LibreOffice isteğe bağlı bileşeni ile PDF dönüştürme + Hex fallback |
| `.odt` | Kısmi | OfficeViewer (`office`) | LibreOffice isteğe bağlı bileşeni ile PDF dönüştürme + Hex fallback |
| `.ods` | Kısmi | OfficeViewer (`office`) | SheetJS / LibreOffice isteğe bağlı bileşeni ile önizleme |
| `.odp` | Kısmi | OfficeViewer (`office`) | LibreOffice isteğe bağlı bileşeni ile PDF dönüştürme + Hex fallback |
| `.odg` | Kısmi | OfficeViewer (`office`) | LibreOffice isteğe bağlı bileşeni ile PDF dönüştürme + Hex fallback |
| `.rtf` | Kısmi | OfficeViewer (`office`) | Yerleşik hafif RTF metin çıkarımı; tam sayfa düzeni için LibreOffice |
| `.wps` | Kısmi | OfficeViewer (`office`) | LibreOffice isteğe bağlı bileşeni ile PDF dönüştürme + Hex fallback |
| `.pages` | Kısmi | OfficeViewer (`office`) | LibreOffice isteğe bağlı bileşeni ile dönüştürme denemesi + Hex fallback |
| `.numbers` | Kısmi | OfficeViewer (`office`) | LibreOffice isteğe bağlı bileşeni ile dönüştürme denemesi + Hex fallback |
| `.key` | Kısmi | OfficeViewer (`office`) | LibreOffice isteğe bağlı bileşeni ile dönüştürme denemesi + Hex fallback |
| `.one` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.pub` | Kısmi | OfficeViewer (`office`) | LibreOffice isteğe bağlı bileşeni ile dönüştürme + Hex fallback |
| `.vsdx` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.vsd` | Kısmi | OfficeViewer (`office`) | LibreOffice isteğe bağlı bileşeni ile dönüştürme + Hex fallback |
| `.oxps` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.xps` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |

## Görsel & RAW

| Uzantı | Kapsam | Görüntüleyici | Not |
| --- | --- | --- | --- |
| `.png` | Tam | ImageViewer (`image`) | ImageViewer eklentisi ile doğrudan görüntüleme |
| `.jpg` | Tam | ImageViewer (`image`) | ImageViewer eklentisi ile doğrudan görüntüleme |
| `.jpeg` | Tam | ImageViewer (`image`) | ImageViewer eklentisi ile doğrudan görüntüleme |
| `.jpe` | Tam | ImageViewer (`image`) | ImageViewer eklentisi ile doğrudan görüntüleme |
| `.jfif` | Tam | ImageViewer (`image`) | ImageViewer eklentisi ile doğrudan görüntüleme |
| `.gif` | Tam | ImageViewer (`image`) | ImageViewer eklentisi ile doğrudan görüntüleme |
| `.webp` | Tam | ImageViewer (`image`) | ImageViewer eklentisi ile doğrudan görüntüleme |
| `.bmp` | Tam | ImageViewer (`image`) | ImageViewer eklentisi ile doğrudan görüntüleme |
| `.ico` | Tam | ImageViewer (`image`) | ImageViewer eklentisi ile doğrudan görüntüleme |
| `.cur` | Tam | ImageViewer (`image`) | ImageViewer eklentisi ile doğrudan görüntüleme |
| `.avif` | Tam | ImageViewer (`image`) | ImageViewer eklentisi ile doğrudan görüntüleme |
| `.heic` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni veya gömülü EXIF önizleme |
| `.heif` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni veya gömülü EXIF önizleme |
| `.tif` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni ile PNG dönüştürme |
| `.tiff` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni ile PNG dönüştürme |
| `.tga` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni ile PNG dönüştürme |
| `.psd` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni ile birleşik katman önizleme |
| `.psb` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni ile önizleme |
| `.xcf` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni ile önizleme |
| `.exr` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni ile önizleme |
| `.hdr` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni ile önizleme |
| `.dds` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni ile önizleme |
| `.cr2` | Kısmi | ImageViewer (`image`) | Gömülü JPEG önizleme + ImageMagick RAW dönüştürme |
| `.cr3` | Kısmi | ImageViewer (`image`) | Gömülü JPEG önizleme + ImageMagick RAW dönüştürme |
| `.nef` | Kısmi | ImageViewer (`image`) | Gömülü JPEG önizleme + ImageMagick RAW dönüştürme |
| `.nrw` | Kısmi | ImageViewer (`image`) | Gömülü JPEG önizleme + ImageMagick RAW dönüştürme |
| `.arw` | Kısmi | ImageViewer (`image`) | Gömülü JPEG önizleme + ImageMagick RAW dönüştürme |
| `.srf` | Kısmi | ImageViewer (`image`) | Gömülü JPEG önizleme + ImageMagick RAW dönüştürme |
| `.sr2` | Kısmi | ImageViewer (`image`) | Gömülü JPEG önizleme + ImageMagick RAW dönüştürme |
| `.dng` | Kısmi | ImageViewer (`image`) | Gömülü JPEG önizleme + ImageMagick RAW dönüştürme |
| `.orf` | Kısmi | ImageViewer (`image`) | Gömülü JPEG önizleme + ImageMagick RAW dönüştürme |
| `.rw2` | Kısmi | ImageViewer (`image`) | Gömülü JPEG önizleme + ImageMagick RAW dönüştürme |
| `.raf` | Kısmi | ImageViewer (`image`) | Gömülü JPEG önizleme + ImageMagick RAW dönüştürme |
| `.pef` | Kısmi | ImageViewer (`image`) | Gömülü JPEG önizleme + ImageMagick RAW dönüştürme |
| `.x3f` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.raw` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.jp2` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni ile PNG dönüştürme |
| `.jxl` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni ile PNG dönüştürme |
| `.qoi` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.pcx` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni ile PNG dönüştürme |
| `.pbm` | Tam | NetpbmViewer (`netpbm`) | NetpbmViewer eklentisi ile doğrudan görüntüleme |
| `.pgm` | Tam | NetpbmViewer (`netpbm`) | NetpbmViewer eklentisi ile doğrudan görüntüleme |
| `.ppm` | Tam | NetpbmViewer (`netpbm`) | NetpbmViewer eklentisi ile doğrudan görüntüleme |
| `.xbm` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni ile PNG dönüştürme |
| `.wbmp` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni ile PNG dönüştürme |

## Vektör & Baskı

| Uzantı | Kapsam | Görüntüleyici | Not |
| --- | --- | --- | --- |
| `.svg` | Tam | SvgViewer (`svg`) | SvgViewer eklentisi ile doğrudan görüntüleme |
| `.svgz` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.eps` | Kısmi | PostScriptViewer (`postscript`) | Ghostscript isteğe bağlı bileşeni ile PDF önizleme + Hex analizi |
| `.ps` | Kısmi | PostScriptViewer (`postscript`) | Ghostscript isteğe bağlı bileşeni ile PDF önizleme + Hex analizi |
| `.ai` | Kısmi | PostScriptViewer (`postscript`) | PDF uyumlu AI dosyaları yerleşik PdfViewer; PostScript AI için Ghostscript bileşeni |
| `.cdr` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.wmf` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.emf` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.sketch` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.fig` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.xd` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.indd` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |

## Ses & Video

| Uzantı | Kapsam | Görüntüleyici | Not |
| --- | --- | --- | --- |
| `.mp3` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.wav` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.flac` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.ogg` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.oga` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.opus` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.m4a` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.aac` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.wma` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.aiff` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.aif` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.amr` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.mid` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.midi` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.mp4` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.m4v` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.webm` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.mkv` | Kısmi | MediaViewer (`media`) | Codec uyumluluğuna göre doğrudan veya ffmpeg HLS akışı |
| `.mov` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.avi` | Kısmi | MediaViewer (`media`) | ffmpeg ile uyumlu akışa aktarım |
| `.wmv` | Kısmi | MediaViewer (`media`) | ffmpeg ile uyumlu akışa aktarım |
| `.flv` | Kısmi | MediaViewer (`media`) | ffmpeg ile uyumlu akışa aktarım |
| `.m2ts` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.3gp` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.3g2` | Kısmi | MediaViewer (`media`) | ffmpeg ile uyumlu akışa aktarım |
| `.ogv` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.vob` | Kısmi | MediaViewer (`media`) | ffmpeg ile uyumlu akışa aktarım |
| `.rmvb` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.asf` | Kısmi | MediaViewer (`media`) | ffmpeg ile uyumlu akışa aktarım |

## Arşiv & Disk İmajı

| Uzantı | Kapsam | Görüntüleyici | Not |
| --- | --- | --- | --- |
| `.zip` | Tam | ArchiveViewer (`archive`) | ArchiveViewer eklentisi ile doğrudan görüntüleme |
| `.7z` | Tam | ArchiveViewer (`archive`) | ArchiveViewer eklentisi ile doğrudan görüntüleme |
| `.rar` | Tam | ArchiveViewer (`archive`) | ArchiveViewer eklentisi ile doğrudan görüntüleme |
| `.tar` | Tam | ArchiveViewer (`archive`) | ArchiveViewer eklentisi ile doğrudan görüntüleme |
| `.gz` | Kısmi | ArchiveViewer (`archive`) | 7-Zip ile sıkıştırılmış tekil girdi listeleme |
| `.tgz` | Tam | ArchiveViewer (`archive`) | ArchiveViewer eklentisi ile doğrudan görüntüleme |
| `.bz2` | Kısmi | ArchiveViewer (`archive`) | 7-Zip ile sıkıştırılmış tekil girdi listeleme |
| `.tbz2` | Kısmi | ArchiveViewer (`archive`) | 7-Zip ile tar.bz2 kapsayıcı listeleme |
| `.xz` | Kısmi | ArchiveViewer (`archive`) | 7-Zip ile sıkıştırılmış tekil girdi listeleme |
| `.txz` | Kısmi | ArchiveViewer (`archive`) | 7-Zip ile tar.xz kapsayıcı listeleme |
| `.zst` | Kısmi | ArchiveViewer (`archive`) | 7-Zip ile zstd içerik listeleme |
| `.lz4` | Kısmi | ArchiveViewer (`archive`) | 7-Zip / standart akış listeleme |
| `.cab` | Tam | DiskImageViewer (`disk-image`) | DiskImageViewer eklentisi ile doğrudan görüntüleme |
| `.arj` | Kısmi | ArchiveViewer (`archive`) | 7-Zip ile ARJ arşiv listeleme |
| `.lzh` | Kısmi | ArchiveViewer (`archive`) | 7-Zip ile LZH arşiv listeleme |
| `.iso` | Tam | DiskImageViewer (`disk-image`) | DiskImageViewer eklentisi ile doğrudan görüntüleme |
| `.img` | Tam | DiskImageViewer (`disk-image`) | DiskImageViewer eklentisi ile doğrudan görüntüleme |
| `.vhdx` | Kısmi | DiskImageViewer (`disk-image`) | VHDX başlık ve bölge analizi |
| `.vmdk` | Kısmi | DiskImageViewer (`disk-image`) | VMDK tanımlayıcı/başlık analizi |
| `.vdi` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.qcow2` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.dmg` | Kısmi | DiskImageViewer (`disk-image`) | 7-Zip ile içerik listeleme |
| `.udf` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.nrg` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.bin` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.cue` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |

## 3B Model & CAD

| Uzantı | Kapsam | Görüntüleyici | Not |
| --- | --- | --- | --- |
| `.obj` | Tam | ModelViewer (`model`) | ModelViewer eklentisi ile doğrudan görüntüleme |
| `.stl` | Tam | ModelViewer (`model`) | ModelViewer eklentisi ile doğrudan görüntüleme |
| `.gltf` | Tam | ModelViewer (`model`) | ModelViewer eklentisi ile doğrudan görüntüleme |
| `.glb` | Tam | ModelViewer (`model`) | ModelViewer eklentisi ile doğrudan görüntüleme |
| `.ply` | Tam | ModelViewer (`model`) | ModelViewer eklentisi ile doğrudan görüntüleme |
| `.fbx` | Tam | ModelViewer (`model`) | ModelViewer eklentisi ile doğrudan görüntüleme |
| `.dae` | Tam | ModelViewer (`model`) | ModelViewer eklentisi ile doğrudan görüntüleme |
| `.3ds` | Tam | ModelViewer (`model`) | ModelViewer eklentisi ile doğrudan görüntüleme |
| `.3mf` | Tam | ModelViewer (`model`) | ModelViewer eklentisi ile doğrudan görüntüleme |
| `.amf` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.dxf` | Tam | CadViewer (`cad`) | CadViewer eklentisi ile doğrudan görüntüleme |
| `.dwg` | Kısmi | CadViewer (`cad`) | Sürüm başlığı, ExifTool metadata ve gömülü küçük resim (tam CAD yok) |
| `.step` | Kısmi | CadViewer (`cad`) | STEP metin başlığı ve varlık istatistiği (3B B-Rep render yok) |
| `.stp` | Kısmi | CadViewer (`cad`) | STEP metin başlığı ve varlık istatistiği (3B B-Rep render yok) |
| `.iges` | Kısmi | CadViewer (`cad`) | IGES başlık/bölüm özeti (3B B-Rep render yok) |
| `.igs` | Kısmi | CadViewer (`cad`) | IGES başlık/bölüm özeti (3B B-Rep render yok) |
| `.brep` | Kısmi | CadViewer (`cad`) | BREP metin başlığı özeti (3B B-Rep render yok) |
| `.brp` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.blend` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.max` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.c4d` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.ma` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.mb` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.usd` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.usdz` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |

## Veritabanı & GIS

| Uzantı | Kapsam | Görüntüleyici | Not |
| --- | --- | --- | --- |
| `.sqlite` | Tam | DatabaseViewer (`database`) | DatabaseViewer eklentisi ile doğrudan görüntüleme |
| `.sqlite3` | Tam | DatabaseViewer (`database`) | DatabaseViewer eklentisi ile doğrudan görüntüleme |
| `.db` | Tam | DatabaseViewer (`database`) | DatabaseViewer eklentisi ile doğrudan görüntüleme |
| `.db3` | Tam | DatabaseViewer (`database`) | DatabaseViewer eklentisi ile doğrudan görüntüleme |
| `.mdb` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.accdb` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.dbf` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.parquet` | Tam | DatabaseViewer (`database`) | DatabaseViewer eklentisi ile doğrudan görüntüleme |
| `.geojson` | Tam | GISViewer (`gis`) | GISViewer eklentisi ile doğrudan görüntüleme |
| `.kml` | Tam | GISViewer (`gis`) | GISViewer eklentisi ile doğrudan görüntüleme |
| `.kmz` | Tam | GISViewer (`gis`) | GISViewer eklentisi ile doğrudan görüntüleme |
| `.gpx` | Tam | GISViewer (`gis`) | GISViewer eklentisi ile doğrudan görüntüleme |
| `.shp` | Tam | GISViewer (`gis`) | GISViewer eklentisi ile doğrudan görüntüleme |
| `.gpkg` | Tam | DatabaseViewer (`database`) | DatabaseViewer eklentisi ile doğrudan görüntüleme |
| `.mbtiles` | Tam | DatabaseViewer (`database`) | DatabaseViewer eklentisi ile doğrudan görüntüleme |

## E-Kitap & Font

| Uzantı | Kapsam | Görüntüleyici | Not |
| --- | --- | --- | --- |
| `.epub` | Tam | EbookViewer (`ebook`) | EbookViewer eklentisi ile doğrudan görüntüleme |
| `.mobi` | Tam | EbookViewer (`ebook`) | EbookViewer eklentisi ile doğrudan görüntüleme |
| `.azw3` | Tam | EbookViewer (`ebook`) | EbookViewer eklentisi ile doğrudan görüntüleme |
| `.azw` | Tam | EbookViewer (`ebook`) | EbookViewer eklentisi ile doğrudan görüntüleme |
| `.kf8` | Tam | EbookViewer (`ebook`) | EbookViewer eklentisi ile doğrudan görüntüleme |
| `.fb2` | Tam | EbookViewer (`ebook`) | EbookViewer eklentisi ile doğrudan görüntüleme |
| `.cbz` | Tam | EbookViewer (`ebook`) | EbookViewer eklentisi ile doğrudan görüntüleme |
| `.cbr` | Tam | EbookViewer (`ebook`) | EbookViewer eklentisi ile doğrudan görüntüleme |
| `.djvu` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.chm` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.ttf` | Tam | FontViewer (`font`) | FontViewer eklentisi ile doğrudan görüntüleme |
| `.otf` | Tam | FontViewer (`font`) | FontViewer eklentisi ile doğrudan görüntüleme |
| `.woff` | Tam | FontViewer (`font`) | FontViewer eklentisi ile doğrudan görüntüleme |
| `.woff2` | Tam | FontViewer (`font`) | FontViewer eklentisi ile doğrudan görüntüleme |
| `.eot` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |

## Çalıştırılabilir & Sistem

| Uzantı | Kapsam | Görüntüleyici | Not |
| --- | --- | --- | --- |
| `.exe` | Tam | ExecutableViewer (`executable`) | ExecutableViewer eklentisi ile doğrudan görüntüleme |
| `.dll` | Tam | ExecutableViewer (`executable`) | ExecutableViewer eklentisi ile doğrudan görüntüleme |
| `.sys` | Tam | ExecutableViewer (`executable`) | ExecutableViewer eklentisi ile doğrudan görüntüleme |
| `.ocx` | Tam | ExecutableViewer (`executable`) | ExecutableViewer eklentisi ile doğrudan görüntüleme |
| `.scr` | Tam | ExecutableViewer (`executable`) | ExecutableViewer eklentisi ile doğrudan görüntüleme |
| `.msi` | Tam | DiskImageViewer (`disk-image`) | DiskImageViewer eklentisi ile doğrudan görüntüleme |
| `.msix` | Tam | ArchiveViewer (`archive`) | ArchiveViewer eklentisi ile doğrudan görüntüleme |
| `.appx` | Tam | ArchiveViewer (`archive`) | ArchiveViewer eklentisi ile doğrudan görüntüleme |
| `.elf` | Tam | ExecutableViewer (`executable`) | ExecutableViewer eklentisi ile doğrudan görüntüleme |
| `.so` | Tam | ExecutableViewer (`executable`) | ExecutableViewer eklentisi ile doğrudan görüntüleme |
| `.o` | Tam | ExecutableViewer (`executable`) | ExecutableViewer eklentisi ile doğrudan görüntüleme |
| `.a` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.dylib` | Tam | ExecutableViewer (`executable`) | ExecutableViewer eklentisi ile doğrudan görüntüleme |
| `.class` | Tam | ExecutableViewer (`executable`) | ExecutableViewer eklentisi ile doğrudan görüntüleme |
| `.jar` | Tam | ExecutableViewer (`executable`) | ExecutableViewer eklentisi ile doğrudan görüntüleme |
| `.war` | Tam | ExecutableViewer (`executable`) | ExecutableViewer eklentisi ile doğrudan görüntüleme |
| `.wasm` | Tam | ExecutableViewer (`executable`) | ExecutableViewer eklentisi ile doğrudan görüntüleme |
| `.apk` | Tam | ExecutableViewer (`executable`) | ExecutableViewer eklentisi ile doğrudan görüntüleme |
| `.dex` | Tam | ExecutableViewer (`executable`) | ExecutableViewer eklentisi ile doğrudan görüntüleme |
| `.deb` | Tam | DiskImageViewer (`disk-image`) | DiskImageViewer eklentisi ile doğrudan görüntüleme |
| `.rpm` | Tam | DiskImageViewer (`disk-image`) | DiskImageViewer eklentisi ile doğrudan görüntüleme |
| `.lnk` | Tam | ShortcutConfigViewer (`shortcut-config`) | ShortcutConfigViewer eklentisi ile doğrudan görüntüleme |
| `.url` | Tam | ShortcutConfigViewer (`shortcut-config`) | ShortcutConfigViewer eklentisi ile doğrudan görüntüleme |
| `.desktop` | Tam | ShortcutConfigViewer (`shortcut-config`) | ShortcutConfigViewer eklentisi ile doğrudan görüntüleme |
| `.plist` | Tam | PlistViewer (`plist`) | PlistViewer eklentisi ile doğrudan görüntüleme |
| `.cer` | Tam | CertificateViewer (`certificate`) | CertificateViewer eklentisi ile doğrudan görüntüleme |
| `.crt` | Tam | CertificateViewer (`certificate`) | CertificateViewer eklentisi ile doğrudan görüntüleme |
| `.pem` | Tam | CertificateViewer (`certificate`) | CertificateViewer eklentisi ile doğrudan görüntüleme |
| `.der` | Tam | CertificateViewer (`certificate`) | CertificateViewer eklentisi ile doğrudan görüntüleme |
| `.p12` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.pfx` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.csr` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.evtx` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.dmp` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.pdb` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |

## Bilimsel & Veri

| Uzantı | Kapsam | Görüntüleyici | Not |
| --- | --- | --- | --- |
| `.h5` | Tam | ScientificViewer (`scientific`) | ScientificViewer eklentisi ile doğrudan görüntüleme |
| `.hdf5` | Tam | ScientificViewer (`scientific`) | ScientificViewer eklentisi ile doğrudan görüntüleme |
| `.hdf` | Tam | ScientificViewer (`scientific`) | ScientificViewer eklentisi ile doğrudan görüntüleme |
| `.nc` | Tam | ScientificViewer (`scientific`) | ScientificViewer eklentisi ile doğrudan görüntüleme |
| `.cdf` | Tam | ScientificViewer (`scientific`) | ScientificViewer eklentisi ile doğrudan görüntüleme |
| `.fits` | Tam | ScientificViewer (`scientific`) | ScientificViewer eklentisi ile doğrudan görüntüleme |
| `.fit` | Tam | ScientificViewer (`scientific`) | ScientificViewer eklentisi ile doğrudan görüntüleme |
| `.fts` | Tam | ScientificViewer (`scientific`) | ScientificViewer eklentisi ile doğrudan görüntüleme |
| `.npy` | Tam | ScientificViewer (`scientific`) | ScientificViewer eklentisi ile doğrudan görüntüleme |
| `.npz` | Tam | ScientificViewer (`scientific`) | ScientificViewer eklentisi ile doğrudan görüntüleme |
| `.pkl` | Kısmi | ScientificViewer (`scientific`) | Güvenli opcode analizi (kod çalıştırmadan şema inceleme) |
| `.pickle` | Kısmi | ScientificViewer (`scientific`) | Güvenli opcode analizi (kod çalıştırmadan şema inceleme) |
| `.feather` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.arrow` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.mat` | Tam | ScientificViewer (`scientific`) | ScientificViewer eklentisi ile doğrudan görüntüleme |
| `.rds` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.rdata` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.sav` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.dta` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.dicom` | Tam | ScientificViewer (`scientific`) | ScientificViewer eklentisi ile doğrudan görüntüleme |
| `.dcm` | Tam | ScientificViewer (`scientific`) | ScientificViewer eklentisi ile doğrudan görüntüleme |

## E-posta / Ağ / Medya Yardımcıları

| Uzantı | Kapsam | Görüntüleyici | Not |
| --- | --- | --- | --- |
| `.eml` | Tam | EmailViewer (`email`) | EmailViewer eklentisi ile doğrudan görüntüleme |
| `.msg` | Kısmi | EmailViewer (`email`) | OLE/CFB başlık ve gövde ayrıştırma |
| `.mbox` | Kısmi | MboxViewer (`mbox`) | MBOX ileti sınırları ve başlık/özet tablosu |
| `.pst` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.ost` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.ics` | Tam | CalendarContactViewer (`calendar-contact`) | CalendarContactViewer eklentisi ile doğrudan görüntüleme |
| `.vcf` | Tam | CalendarContactViewer (`calendar-contact`) | CalendarContactViewer eklentisi ile doğrudan görüntüleme |
| `.torrent` | Tam | TorrentViewer (`torrent`) | TorrentViewer eklentisi ile doğrudan görüntüleme |
| `.har` | Tam | HarViewer (`har`) | HarViewer eklentisi ile doğrudan görüntüleme |
| `.pcap` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.pcapng` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.srt` | Tam | SubtitleViewer (`subtitle`) | SubtitleViewer eklentisi ile doğrudan görüntüleme |
| `.vtt` | Tam | SubtitleViewer (`subtitle`) | SubtitleViewer eklentisi ile doğrudan görüntüleme |
| `.ass` | Tam | SubtitleViewer (`subtitle`) | SubtitleViewer eklentisi ile doğrudan görüntüleme |
| `.ssa` | Tam | SubtitleViewer (`subtitle`) | SubtitleViewer eklentisi ile doğrudan görüntüleme |
| `.sub` | Tam | SubtitleViewer (`subtitle`) | SubtitleViewer eklentisi ile doğrudan görüntüleme |
| `.m3u` | Tam | PlaylistViewer (`playlist`) | PlaylistViewer eklentisi ile doğrudan görüntüleme |
| `.m3u8` | Tam | PlaylistViewer (`playlist`) | PlaylistViewer eklentisi ile doğrudan görüntüleme |
| `.pls` | Tam | PlaylistViewer (`playlist`) | PlaylistViewer eklentisi ile doğrudan görüntüleme |
| `.xspf` | Tam | PlaylistViewer (`playlist`) | PlaylistViewer eklentisi ile doğrudan görüntüleme |
