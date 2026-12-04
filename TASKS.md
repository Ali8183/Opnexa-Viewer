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

## Sırada

- PDF viewer.

## Bilinen sorunlar

- Henüz PDF viewer'ı veya dönüştürücü entegrasyonu yok.
- Metadata'nın detaylandırılması ve dosya içinden metin dizeleri çıkarımı henüz
  eklenmedi.
