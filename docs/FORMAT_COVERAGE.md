# Format Kapsam Matrisi (`FORMAT_COVERAGE.md`)

Bu belge `npm run coverage:report` (`scripts/coverage-report.ts`) tarafından görüntüleyici kayıt defteri (`src/renderer/src/viewers/registry.ts`) taranarak otomatik üretilir.

## Özet

| Kapsam Düzeyi | Uzantı Sayısı | Oran | Açıklama |
| --- | ---: | ---: | --- |
| **Tam** | 162 | %42.3 | Yerleşik özel görüntüleyici ile doğrudan açılır |
| **Kısmi** | 56 | %14.6 | Başlık/metadata önizleme veya isteğe bağlı bileşen (LibreOffice, ImageMagick, Ghostscript, ffmpeg) ile açılır |
| **Sadece Analiz** | 165 | %43.1 | Özel görüntüleyici yok; HexViewer + strings + entropi + ExifTool/magic incelemesine düşer |
| **Toplam Referans Uzantı** | **383** | **%100.0** | 12 kategori üzerinden taranan yaygın uzantılar |

## Kategori Özeti

| Kategori | Toplam | Tam | Kısmi | Sadece Analiz |
| --- | ---: | ---: | ---: | ---: |
| Metin & Kod | 110 | 48 | 1 | 61 |
| Belge & Ofis | 30 | 5 | 13 | 12 |
| Görsel & RAW | 45 | 8 | 23 | 14 |
| Vektör & Baskı | 12 | 1 | 3 | 8 |
| Ses & Video | 29 | 15 | 4 | 10 |
| Arşiv & Disk İmajı | 26 | 8 | 3 | 15 |
| 3B Model & CAD | 25 | 10 | 6 | 9 |
| Veritabanı & GIS | 15 | 10 | 0 | 5 |
| E-Kitap & Font | 15 | 11 | 0 | 4 |
| Çalıştırılabilir & Sistem | 35 | 24 | 0 | 11 |
| Bilimsel & Veri | 21 | 11 | 2 | 8 |
| E-posta / Ağ / Medya Yardımcıları | 20 | 11 | 1 | 8 |

## Yalnızca Hex / Analiz Seviyesinde Kalan Yaygın Uzantılar

- `.scss` (Metin & Kod)
- `.sass` (Metin & Kod)
- `.less` (Metin & Kod)
- `.mjs` (Metin & Kod)
- `.cjs` (Metin & Kod)
- `.cts` (Metin & Kod)
- `.jsonc` (Metin & Kod)
- `.json5` (Metin & Kod)
- `.xsd` (Metin & Kod)
- `.xsl` (Metin & Kod)
- `.xslt` (Metin & Kod)
- `.cfg` (Metin & Kod)
- `.conf` (Metin & Kod)
- `.env` (Metin & Kod)
- `.properties` (Metin & Kod)
- `.pyw` (Metin & Kod)
- `.kts` (Metin & Kod)
- `.hh` (Metin & Kod)
- `.fs` (Metin & Kod)
- `.m` (Metin & Kod)
- `.mm` (Metin & Kod)
- `.pl` (Metin & Kod)
- `.pm` (Metin & Kod)
- `.bash` (Metin & Kod)
- `.zsh` (Metin & Kod)
- `.fish` (Metin & Kod)
- `.psm1` (Metin & Kod)
- `.cmd` (Metin & Kod)
- `.vbs` (Metin & Kod)
- `.awk` (Metin & Kod)
- `.sed` (Metin & Kod)
- `.vim` (Metin & Kod)
- `.ex` (Metin & Kod)
- `.exs` (Metin & Kod)
- `.erl` (Metin & Kod)
- `.hrl` (Metin & Kod)
- `.hs` (Metin & Kod)
- `.clj` (Metin & Kod)
- `.cljs` (Metin & Kod)
- `.elm` (Metin & Kod)
- `.zig` (Metin & Kod)
- `.nim` (Metin & Kod)
- `.v` (Metin & Kod)
- `.sv` (Metin & Kod)
- `.vhdl` (Metin & Kod)
- `.asm` (Metin & Kod)
- `.s` (Metin & Kod)
- `.graphql` (Metin & Kod)
- `.gql` (Metin & Kod)
- `.proto` (Metin & Kod)
- `.tf` (Metin & Kod)
- `.tfvars` (Metin & Kod)
- `.hcl` (Metin & Kod)
- `.dockerfile` (Metin & Kod)
- `.makefile` (Metin & Kod)
- `.cmake` (Metin & Kod)
- `.gradle` (Metin & Kod)
- `.rst` (Metin & Kod)
- `.adoc` (Metin & Kod)
- `.tex` (Metin & Kod)
- `.bib` (Metin & Kod)
- `.docm` (Belge & Ofis)
- `.dotx` (Belge & Ofis)
- `.xlsb` (Belge & Ofis)
- `.pptm` (Belge & Ofis)
- `.dot` (Belge & Ofis)
- `.xlt` (Belge & Ofis)
- `.pps` (Belge & Ofis)
- `.odg` (Belge & Ofis)
- `.one` (Belge & Ofis)
- `.vsdx` (Belge & Ofis)
- `.oxps` (Belge & Ofis)
- `.xps` (Belge & Ofis)
- `.jpe` (Görsel & RAW)
- `.jfif` (Görsel & RAW)
- `.cur` (Görsel & RAW)
- `.psb` (Görsel & RAW)
- `.nrw` (Görsel & RAW)
- `.srf` (Görsel & RAW)
- `.sr2` (Görsel & RAW)
- `.x3f` (Görsel & RAW)
- `.raw` (Görsel & RAW)
- `.qoi` (Görsel & RAW)
- `.pbm` (Görsel & RAW)
- `.pgm` (Görsel & RAW)
- `.ppm` (Görsel & RAW)
- `.wbmp` (Görsel & RAW)
- `.svgz` (Vektör & Baskı)
- `.cdr` (Vektör & Baskı)
- `.wmf` (Vektör & Baskı)
- `.emf` (Vektör & Baskı)
- `.sketch` (Vektör & Baskı)
- `.fig` (Vektör & Baskı)
- `.xd` (Vektör & Baskı)
- `.indd` (Vektör & Baskı)
- `.oga` (Ses & Video)
- `.aif` (Ses & Video)
- `.mid` (Ses & Video)
- `.midi` (Ses & Video)
- `.m4v` (Ses & Video)
- `.3g2` (Ses & Video)
- `.ogv` (Ses & Video)
- `.vob` (Ses & Video)
- `.rmvb` (Ses & Video)
- `.asf` (Ses & Video)
- `.gz` (Arşiv & Disk İmajı)
- `.bz2` (Arşiv & Disk İmajı)
- `.tbz2` (Arşiv & Disk İmajı)
- `.xz` (Arşiv & Disk İmajı)
- `.txz` (Arşiv & Disk İmajı)
- `.zst` (Arşiv & Disk İmajı)
- `.lz4` (Arşiv & Disk İmajı)
- `.arj` (Arşiv & Disk İmajı)
- `.lzh` (Arşiv & Disk İmajı)
- `.vdi` (Arşiv & Disk İmajı)
- `.qcow2` (Arşiv & Disk İmajı)
- `.udf` (Arşiv & Disk İmajı)
- `.nrg` (Arşiv & Disk İmajı)
- `.bin` (Arşiv & Disk İmajı)
- `.cue` (Arşiv & Disk İmajı)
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
- `.gpkg` (Veritabanı & GIS)
- `.mbtiles` (Veritabanı & GIS)
- `.azw` (E-Kitap & Font)
- `.djvu` (E-Kitap & Font)
- `.chm` (E-Kitap & Font)
- `.eot` (E-Kitap & Font)
- `.msix` (Çalıştırılabilir & Sistem)
- `.appx` (Çalıştırılabilir & Sistem)
- `.a` (Çalıştırılabilir & Sistem)
- `.war` (Çalıştırılabilir & Sistem)
- `.der` (Çalıştırılabilir & Sistem)
- `.p12` (Çalıştırılabilir & Sistem)
- `.pfx` (Çalıştırılabilir & Sistem)
- `.csr` (Çalıştırılabilir & Sistem)
- `.evtx` (Çalıştırılabilir & Sistem)
- `.dmp` (Çalıştırılabilir & Sistem)
- `.pdb` (Çalıştırılabilir & Sistem)
- `.fts` (Bilimsel & Veri)
- `.feather` (Bilimsel & Veri)
- `.arrow` (Bilimsel & Veri)
- `.rds` (Bilimsel & Veri)
- `.rdata` (Bilimsel & Veri)
- `.sav` (Bilimsel & Veri)
- `.dta` (Bilimsel & Veri)
- `.dicom` (Bilimsel & Veri)
- `.mbox` (E-posta / Ağ / Medya Yardımcıları)
- `.pst` (E-posta / Ağ / Medya Yardımcıları)
- `.ost` (E-posta / Ağ / Medya Yardımcıları)
- `.pcap` (E-posta / Ağ / Medya Yardımcıları)
- `.pcapng` (E-posta / Ağ / Medya Yardımcıları)
- `.ssa` (E-posta / Ağ / Medya Yardımcıları)
- `.sub` (E-posta / Ağ / Medya Yardımcıları)
- `.xspf` (E-posta / Ağ / Medya Yardımcıları)

## Metin & Kod

| Uzantı | Kapsam | Görüntüleyici | Not |
| --- | --- | --- | --- |
| `.txt` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.md` | Tam | MarkdownViewer (`markdown`) | MarkdownViewer eklentisi ile doğrudan görüntüleme |
| `.markdown` | Tam | MarkdownViewer (`markdown`) | MarkdownViewer eklentisi ile doğrudan görüntüleme |
| `.html` | Tam | HtmlPreviewViewer (`html-preview`) | HtmlPreviewViewer eklentisi ile doğrudan görüntüleme |
| `.htm` | Tam | HtmlPreviewViewer (`html-preview`) | HtmlPreviewViewer eklentisi ile doğrudan görüntüleme |
| `.css` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.scss` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.sass` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.less` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.js` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.mjs` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.cjs` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.jsx` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.ts` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.mts` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.cts` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.tsx` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.json` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.jsonc` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.json5` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.jsonl` | Tam | JsonlViewer (`jsonl`) | JsonlViewer eklentisi ile doğrudan görüntüleme |
| `.ndjson` | Tam | JsonlViewer (`jsonl`) | JsonlViewer eklentisi ile doğrudan görüntüleme |
| `.xml` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.xsd` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.xsl` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.xslt` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.yaml` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.yml` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.toml` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.ini` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.cfg` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.conf` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.env` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.properties` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.csv` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.tsv` | Tam | OfficeViewer (`office`) | OfficeViewer eklentisi ile doğrudan görüntüleme |
| `.log` | Tam | LogViewer (`log`) | LogViewer eklentisi ile doğrudan görüntüleme |
| `.diff` | Tam | DiffViewer (`diff`) | DiffViewer eklentisi ile doğrudan görüntüleme |
| `.patch` | Tam | DiffViewer (`diff`) | DiffViewer eklentisi ile doğrudan görüntüleme |
| `.sql` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.py` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.pyw` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.ipynb` | Tam | NotebookViewer (`notebook`) | NotebookViewer eklentisi ile doğrudan görüntüleme |
| `.rb` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.php` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.java` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.kt` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.kts` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.scala` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.go` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.rs` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.c` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.h` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.cpp` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.hpp` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.cc` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.hh` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.cs` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.fs` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.swift` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.m` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.mm` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.r` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.lua` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.pl` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.pm` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.sh` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.bash` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.zsh` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.fish` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.ps1` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.psm1` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.bat` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.cmd` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.vbs` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.awk` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.sed` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.vim` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.dart` | Tam | TextViewer (`text`) | TextViewer eklentisi ile doğrudan görüntüleme |
| `.ex` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.exs` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.erl` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.hrl` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.hs` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.clj` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.cljs` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.elm` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.zig` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.nim` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.v` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.sv` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.vhd` | Kısmi | DiskImageViewer (`disk-image`) | VHD altbilgi/başlık analizi |
| `.vhdl` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.asm` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.s` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.graphql` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.gql` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.proto` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.tf` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.tfvars` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.hcl` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.dockerfile` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.makefile` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.cmake` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.gradle` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.rst` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.adoc` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.tex` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.bib` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.reg` | Tam | ShortcutConfigViewer (`shortcut-config`) | ShortcutConfigViewer eklentisi ile doğrudan görüntüleme |

## Belge & Ofis

| Uzantı | Kapsam | Görüntüleyici | Not |
| --- | --- | --- | --- |
| `.pdf` | Tam | PdfViewer (`pdf`) | PdfViewer eklentisi ile doğrudan görüntüleme |
| `.docx` | Tam | OfficeViewer (`office`) | OfficeViewer eklentisi ile doğrudan görüntüleme |
| `.docm` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.dotx` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.xlsx` | Tam | OfficeViewer (`office`) | OfficeViewer eklentisi ile doğrudan görüntüleme |
| `.xlsm` | Tam | OfficeViewer (`office`) | OfficeViewer eklentisi ile doğrudan görüntüleme |
| `.xlsb` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.pptx` | Tam | OfficeViewer (`office`) | OfficeViewer eklentisi ile doğrudan görüntüleme |
| `.pptm` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.doc` | Kısmi | OfficeViewer (`office`) | LibreOffice isteğe bağlı bileşeni ile PDF dönüştürme + Hex fallback |
| `.dot` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.xls` | Kısmi | OfficeViewer (`office`) | SheetJS / LibreOffice isteğe bağlı bileşeni ile önizleme |
| `.xlt` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.ppt` | Kısmi | OfficeViewer (`office`) | LibreOffice isteğe bağlı bileşeni ile PDF dönüştürme + Hex fallback |
| `.pps` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.odt` | Kısmi | OfficeViewer (`office`) | LibreOffice isteğe bağlı bileşeni ile PDF dönüştürme + Hex fallback |
| `.ods` | Kısmi | OfficeViewer (`office`) | SheetJS / LibreOffice isteğe bağlı bileşeni ile önizleme |
| `.odp` | Kısmi | OfficeViewer (`office`) | LibreOffice isteğe bağlı bileşeni ile PDF dönüştürme + Hex fallback |
| `.odg` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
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
| `.jpe` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.jfif` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.gif` | Tam | ImageViewer (`image`) | ImageViewer eklentisi ile doğrudan görüntüleme |
| `.webp` | Tam | ImageViewer (`image`) | ImageViewer eklentisi ile doğrudan görüntüleme |
| `.bmp` | Tam | ImageViewer (`image`) | ImageViewer eklentisi ile doğrudan görüntüleme |
| `.ico` | Tam | ImageViewer (`image`) | ImageViewer eklentisi ile doğrudan görüntüleme |
| `.cur` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.avif` | Tam | ImageViewer (`image`) | ImageViewer eklentisi ile doğrudan görüntüleme |
| `.heic` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni veya gömülü EXIF önizleme |
| `.heif` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni veya gömülü EXIF önizleme |
| `.tif` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni ile PNG dönüştürme |
| `.tiff` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni ile PNG dönüştürme |
| `.tga` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni ile PNG dönüştürme |
| `.psd` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni ile birleşik katman önizleme |
| `.psb` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.xcf` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni ile önizleme |
| `.exr` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni ile önizleme |
| `.hdr` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni ile önizleme |
| `.dds` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni ile önizleme |
| `.cr2` | Kısmi | ImageViewer (`image`) | Gömülü JPEG önizleme + ImageMagick RAW dönüştürme |
| `.cr3` | Kısmi | ImageViewer (`image`) | Gömülü JPEG önizleme + ImageMagick RAW dönüştürme |
| `.nef` | Kısmi | ImageViewer (`image`) | Gömülü JPEG önizleme + ImageMagick RAW dönüştürme |
| `.nrw` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.arw` | Kısmi | ImageViewer (`image`) | Gömülü JPEG önizleme + ImageMagick RAW dönüştürme |
| `.srf` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.sr2` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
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
| `.pbm` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.pgm` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.ppm` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.xbm` | Kısmi | ImageViewer (`image`) | ImageMagick isteğe bağlı bileşeni ile PNG dönüştürme |
| `.wbmp` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |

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
| `.oga` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.opus` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.m4a` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.aac` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.wma` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.aiff` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.aif` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.amr` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.mid` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.midi` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.mp4` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.m4v` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.webm` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.mkv` | Kısmi | MediaViewer (`media`) | Codec uyumluluğuna göre doğrudan veya ffmpeg HLS akışı |
| `.mov` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.avi` | Kısmi | MediaViewer (`media`) | ffmpeg ile uyumlu akışa aktarım |
| `.wmv` | Kısmi | MediaViewer (`media`) | ffmpeg ile uyumlu akışa aktarım |
| `.flv` | Kısmi | MediaViewer (`media`) | ffmpeg ile uyumlu akışa aktarım |
| `.m2ts` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.3gp` | Tam | MediaViewer (`media`) | MediaViewer eklentisi ile doğrudan görüntüleme |
| `.3g2` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.ogv` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.vob` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.rmvb` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.asf` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |

## Arşiv & Disk İmajı

| Uzantı | Kapsam | Görüntüleyici | Not |
| --- | --- | --- | --- |
| `.zip` | Tam | ArchiveViewer (`archive`) | ArchiveViewer eklentisi ile doğrudan görüntüleme |
| `.7z` | Tam | ArchiveViewer (`archive`) | ArchiveViewer eklentisi ile doğrudan görüntüleme |
| `.rar` | Tam | ArchiveViewer (`archive`) | ArchiveViewer eklentisi ile doğrudan görüntüleme |
| `.tar` | Tam | ArchiveViewer (`archive`) | ArchiveViewer eklentisi ile doğrudan görüntüleme |
| `.gz` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.tgz` | Tam | ArchiveViewer (`archive`) | ArchiveViewer eklentisi ile doğrudan görüntüleme |
| `.bz2` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.tbz2` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.xz` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.txz` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.zst` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.lz4` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.cab` | Tam | DiskImageViewer (`disk-image`) | DiskImageViewer eklentisi ile doğrudan görüntüleme |
| `.arj` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.lzh` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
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
| `.cue` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |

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
| `.gpkg` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.mbtiles` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |

## E-Kitap & Font

| Uzantı | Kapsam | Görüntüleyici | Not |
| --- | --- | --- | --- |
| `.epub` | Tam | EbookViewer (`ebook`) | EbookViewer eklentisi ile doğrudan görüntüleme |
| `.mobi` | Tam | EbookViewer (`ebook`) | EbookViewer eklentisi ile doğrudan görüntüleme |
| `.azw3` | Tam | EbookViewer (`ebook`) | EbookViewer eklentisi ile doğrudan görüntüleme |
| `.azw` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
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
| `.msix` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.appx` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.elf` | Tam | ExecutableViewer (`executable`) | ExecutableViewer eklentisi ile doğrudan görüntüleme |
| `.so` | Tam | ExecutableViewer (`executable`) | ExecutableViewer eklentisi ile doğrudan görüntüleme |
| `.o` | Tam | ExecutableViewer (`executable`) | ExecutableViewer eklentisi ile doğrudan görüntüleme |
| `.a` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.dylib` | Tam | ExecutableViewer (`executable`) | ExecutableViewer eklentisi ile doğrudan görüntüleme |
| `.class` | Tam | ExecutableViewer (`executable`) | ExecutableViewer eklentisi ile doğrudan görüntüleme |
| `.jar` | Tam | ExecutableViewer (`executable`) | ExecutableViewer eklentisi ile doğrudan görüntüleme |
| `.war` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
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
| `.der` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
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
| `.fts` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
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
| `.dicom` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.dcm` | Tam | ScientificViewer (`scientific`) | ScientificViewer eklentisi ile doğrudan görüntüleme |

## E-posta / Ağ / Medya Yardımcıları

| Uzantı | Kapsam | Görüntüleyici | Not |
| --- | --- | --- | --- |
| `.eml` | Tam | EmailViewer (`email`) | EmailViewer eklentisi ile doğrudan görüntüleme |
| `.msg` | Kısmi | EmailViewer (`email`) | OLE/CFB başlık ve gövde ayrıştırma |
| `.mbox` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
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
| `.ssa` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.sub` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
| `.m3u` | Tam | PlaylistViewer (`playlist`) | PlaylistViewer eklentisi ile doğrudan görüntüleme |
| `.m3u8` | Tam | PlaylistViewer (`playlist`) | PlaylistViewer eklentisi ile doğrudan görüntüleme |
| `.pls` | Tam | PlaylistViewer (`playlist`) | PlaylistViewer eklentisi ile doğrudan görüntüleme |
| `.xspf` | Sadece Analiz | HexViewer (`hex`) | Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi |
