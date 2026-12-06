# Test Örnek Dosyaları (`test-fixtures/`)

Bu klasör yalnızca geliştirme ve otomatik testler için küçük açık lisanslı örnek dosyalar içerir ve üretim dağıtım paketinden (`electron-builder.yml` -> `!test-fixtures/**`) hariç tutulur.

- `sample.heic` (`718.114` bayt):
  - **Kaynak**: `https://raw.githubusercontent.com/strukturag/libheif/master/examples/example.heic`
  - **Lisans**: GNU Lesser General Public License v3.0 or later (`LGPL-3.0-or-later`, `strukturag/libheif`)
- `sample.step` (`8.247` bayt):
  - **Kaynak**: `https://github.com/kovacsv/occt-import-js/blob/main/test/testfiles/simple-basic-cube/cube.stp` (`node_modules/occt-import-js/test/testfiles/simple-basic-cube/cube.stp`)
  - **Lisans**: GNU Lesser General Public License v2.1 (`LGPL-2.1` / `occt-import-js` test varlığı)

## Repoya Dahil Edilmeyen Fikstür Politikası (`enron.pst`, `.djvu`, `.chm`, `.blend`)

- **`enron.pst` (ve `.ost` dosyaları)**: `pst-extractor` paketinin `example/testdata/enron.pst` (~`13,3 MiB`) dosyası hem `> 1 MiB` boyutundadır hem de Enron e-posta veri kümesinden gerçek kişi adları/e-posta içerikleri barındırabilir ve bağımsız yeniden dağıtım izni belirsizdir. Bu nedenle **git deposuna kesinlikle kopyalanmaz ve izlenmez**. `newFormats.test.ts` ve `e2e/viewers.spec.ts` dosyaları yerel `node_modules/pst-extractor/example/testdata/enron.pst` varsa bunu salt okunur test eder, yoksa bozuk/eksik PST hata ve HexViewer fallback senaryolarını çalıştırarak testi atlamadan tamamlar.
- **`.chm`, `.djvu`, `.blend`**: Tüm birim ve E2E testlerinde sıfırdan bellekte/geçici dizinde kodla üretilen (`createMinimalChmBuffer`, `createMinimalDjvuFixture`, `createMinimalBlendBuffer`) küçük yapay dosyalar kullanılır.
