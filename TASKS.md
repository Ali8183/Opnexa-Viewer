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

## Sırada

- Diğer formatlar için yeni viewer eklentileri.

## Bilinen sorunlar

- Metadata'nın detaylandırılması ve dosya içinden metin dizeleri çıkarımı henüz
  eklenmedi.
- Ses/video codec oynatma kabiliyeti Electron/Chromium build'ine bağlıdır.
