/**
 * Yerel paketlenmiş WASM dosyalarını hem HTTP dev sunucusu hem de üretim Electron `file://`
 * ortamında ağ isteği gerektirmeden ArrayBuffer olarak yükler.
 */
export async function loadLocalWasmBinary(assetUrl: string): Promise<ArrayBuffer> {
  if (/^(?:https?:|blob:|data:)/i.test(assetUrl)) {
    const response = await fetch(assetUrl)
    if (!response.ok) {
      throw new Error(`WASM dosyası yüklenemedi (${response.status}).`)
    }
    return response.arrayBuffer()
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('GET', assetUrl, true)
    xhr.responseType = 'arraybuffer'
    xhr.onload = () => {
      if (xhr.status === 0 || (xhr.status >= 200 && xhr.status < 300)) {
        if (xhr.response instanceof ArrayBuffer) {
          resolve(xhr.response)
          return
        }
      }
      reject(new Error(`Yerel WASM dosyası okunamadı (durum: ${xhr.status}).`))
    }
    xhr.onerror = () => reject(new Error('Yerel WASM dosyası yüklenirken okuma hatası oluştu.'))
    xhr.send()
  })
}
