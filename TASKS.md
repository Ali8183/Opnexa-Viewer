# Görevler

## Yapıldı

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

## Sırada

- LibreOffice ile ofis belgelerini dönüştürme/önizleme.
- Diğer formatlar için yeni viewer eklentileri ve HexViewer metin dizeleri.

## Bilinen sorunlar

- ImageMagick portable binary'si Windows x64'e özeldir ve kurulu pakette
  yaklaşık 250.63 MiB yer kaplar; diğer platformlarda araç bulunamadı durumu
  korunur.
- EPS/AI için Ghostscript yoktur. RAW dosyalarının tamamında gömülü JPEG
  önizlemesi bulunmaz; ImageMagick'in RAW delegate'i de her kamera modelini
  desteklemeyebilir.
- MOBI/AZW3 desteği parser'ın sağladığı metin/içindekilerle sınırlıdır; biçim
  özellikleri veya DRM korumalı dosyalar desteklenmez.
- Ses/video yerel oynatma desteği Electron/Chromium build'ine ve medya codec'ine
  bağlıdır; desteklenmeyen türlerde FFmpeg dönüştürmesi sunulur.
- HexViewer içinde dosya metin dizelerinin çıkarımı henüz eklenmedi.
