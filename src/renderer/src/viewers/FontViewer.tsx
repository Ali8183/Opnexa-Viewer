import { useEffect, useMemo, useState } from 'react'
import type { FileInfo } from '../../../shared/types'
import { parseFontDetails } from './fontParser'

const SAMPLE_TEXT = 'Çok güzel bir şöför, ğüşiöç ĞÜŞİÖÇ | A-Z a-z 0-9'

export function FontViewerView({
  file,
  content
}: {
  file: FileInfo
  content: Uint8Array
}): React.JSX.Element {
  const [sample, setSample] = useState(SAMPLE_TEXT)
  const [fontLoadState, setFontLoadState] = useState<{
    content: Uint8Array
    familyName: string | null
    error: string | null
  } | null>(null)
  const parseResult = useMemo(() => {
    try {
      return { details: parseFontDetails(content, file.extension), error: null }
    } catch (error) {
      return {
        details: null,
        error: error instanceof Error ? error.message : 'Font dosyası okunamadı.'
      }
    }
  }, [content, file.extension])
  const details = parseResult.details
  const currentFontLoadState = fontLoadState?.content === content ? fontLoadState : null
  const fontFamily = currentFontLoadState?.familyName ?? null
  const fontError = currentFontLoadState?.error ?? null

  useEffect(() => {
    if (!details) return
    const fontFace = new FontFace(details.familyName, content.slice().buffer)
    let active = true
    let loadedFont: FontFace | null = null
    void fontFace
      .load()
      .then((loadedFace) => {
        if (!active) return
        document.fonts.add(loadedFace)
        loadedFont = loadedFace
        setFontLoadState({ content, familyName: details.familyName, error: null })
      })
      .catch((error: unknown) => {
        if (active) {
          setFontLoadState({
            content,
            familyName: null,
            error: error instanceof Error ? error.message : 'Font sayfaya yüklenemedi.'
          })
        }
      })
    return () => {
      active = false
      if (loadedFont) document.fonts.delete(loadedFont)
    }
  }, [content, details])

  if (!details) {
    return (
      <section className="file-viewer font-viewer">
        <p role="alert">{fontError ?? parseResult.error}</p>
      </section>
    )
  }

  return (
    <section className="file-viewer font-viewer" aria-label={`${file.name} font önizlemesi`}>
      <header className="font-details">
        <strong>{details.fullName}</strong>
        <span>Aile: {details.familyName}</span>
        <span>Stil: {details.styleName}</span>
        <span>Glif sayısı: {details.glyphCount.toLocaleString()}</span>
        <span>Dil desteği: {details.languages.join(', ')}</span>
        <span>Unicode aralıkları: {details.unicodeRanges.join(', ')}</span>
      </header>
      {fontError && <p role="alert">{fontError}</p>}
      <label className="font-sample-input">
        Önizleme metni
        <input value={sample} onChange={(event) => setSample(event.target.value)} />
      </label>
      <div className="font-preview" style={{ fontFamily: fontFamily ?? 'sans-serif' }}>
        {[24, 36, 52].map((size) => (
          <p key={size} style={{ fontSize: `${size}px` }}>
            {sample}
          </p>
        ))}
      </div>
      <div className="font-glyph-grid" aria-label="Glif ızgarası">
        {details.glyphs.map((codePoint) => (
          <span key={codePoint} title={`U+${codePoint.toString(16).toUpperCase()}`}>
            {String.fromCodePoint(codePoint)}
          </span>
        ))}
      </div>
    </section>
  )
}
