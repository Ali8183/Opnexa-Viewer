import { useEffect, useRef, useState } from 'react'
import type {
  DicomImagePreview,
  FileInfo,
  FitsImagePreview,
  ScientificDocument,
  ViewerRenderContext
} from '../../../shared/types'

function FitsCanvas({ image }: { image: FitsImagePreview }): React.JSX.Element {
  const [scaleMode, setScaleMode] = useState<'zscale' | 'minmax'>('zscale')
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const imgData = ctx.createImageData(image.width, image.height)
    const low = scaleMode === 'zscale' ? image.zMin : image.min
    const high = scaleMode === 'zscale' ? image.zMax : image.max
    const span = high > low ? high - low : 1

    for (let i = 0; i < image.data.length; i += 1) {
      const normalized = Math.max(0, Math.min(1, (image.data[i] - low) / span))
      const gray = Math.round(normalized * 255)
      const p = i * 4
      imgData.data[p] = gray
      imgData.data[p + 1] = gray
      imgData.data[p + 2] = gray
      imgData.data[p + 3] = 255
    }
    ctx.putImageData(imgData, 0, 0)
  }, [image, scaleMode])

  return (
    <div className="scientific-canvas-block">
      <div className="analysis-toolbar">
        <span>
          Görüntü Boyutu: {image.width} × {image.height}
        </span>
        <span>
          Min/Max: {image.min.toFixed(2)} / {image.max.toFixed(2)}
        </span>
        <label>
          Ölçekleme
          <select
            value={scaleMode}
            onChange={(event) =>
              setScaleMode(event.target.value === 'minmax' ? 'minmax' : 'zscale')
            }
          >
            <option value="zscale">ZScale (%2–%98)</option>
            <option value="minmax">Min–Max</option>
          </select>
        </label>
      </div>
      <canvas
        ref={canvasRef}
        width={image.width}
        height={image.height}
        className="scientific-canvas"
        aria-label="FITS 2B görüntü önizlemesi"
      />
    </div>
  )
}

function DicomCanvas({ image }: { image: DicomImagePreview }): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const imgData = ctx.createImageData(image.width, image.height)
    const count = image.width * image.height
    for (let i = 0; i < count; i += 1) {
      const dst = i * 4
      if (image.samplesPerPixel === 3) {
        const src = i * 3
        imgData.data[dst] = image.pixels[src] ?? 0
        imgData.data[dst + 1] = image.pixels[src + 1] ?? 0
        imgData.data[dst + 2] = image.pixels[src + 2] ?? 0
      } else {
        const g = image.pixels[i] ?? 0
        imgData.data[dst] = g
        imgData.data[dst + 1] = g
        imgData.data[dst + 2] = g
      }
      imgData.data[dst + 3] = 255
    }
    ctx.putImageData(imgData, 0, 0)
  }, [image])

  return (
    <div className="scientific-canvas-block">
      <p>
        DICOM Piksel Önizlemesi ({image.width} × {image.height})
      </p>
      <canvas
        ref={canvasRef}
        width={image.width}
        height={image.height}
        className="scientific-canvas"
        aria-label="DICOM görüntü önizlemesi"
      />
    </div>
  )
}

export function ScientificViewerView({
  file,
  document,
  context
}: {
  file: FileInfo
  document: ScientificDocument
  context?: ViewerRenderContext
}): React.JSX.Element {
  const [showSensitive, setShowSensitive] = useState(false)
  const [selectedHdu, setSelectedHdu] = useState(0)

  if (document.format === 'Pickle') {
    return (
      <section
        className="file-viewer scientific-viewer"
        aria-label={`${file.name} Pickle güvenlik uyarısı`}
      >
        <div className="truncated-warning" role="alert">
          <p>{document.blockReason}</p>
        </div>
        {context?.openAsHex && (
          <button type="button" onClick={context.openAsHex}>
            Hex / Analiz görünümünde aç
          </button>
        )}
      </section>
    )
  }

  if (document.format === 'FITS') {
    const activeHdu = document.hdus[selectedHdu] ?? document.hdus[0]
    return (
      <section className="file-viewer scientific-viewer" aria-label={`${file.name} FITS görünümü`}>
        {document.image && <FitsCanvas image={document.image} />}
        <div className="analysis-toolbar">
          <label>
            HDU Seçimi
            <select
              value={selectedHdu}
              onChange={(event) => setSelectedHdu(Number(event.target.value))}
            >
              {document.hdus.map((hdu) => (
                <option key={hdu.index} value={hdu.index}>
                  #{hdu.index} — {hdu.name} ({hdu.naxis.join('×') || 'başlık'})
                </option>
              ))}
            </select>
          </label>
        </div>
        {activeHdu && (
          <div className="analysis-table-wrap">
            <table className="analysis-table">
              <thead>
                <tr>
                  <th>Anahtar</th>
                  <th>Değer</th>
                  <th>Açıklama</th>
                </tr>
              </thead>
              <tbody>
                {activeHdu.cards.map((card, index) => (
                  <tr key={`${card.key}-${index}`}>
                    <td className="mono-cell">{card.key}</td>
                    <td className="mono-cell">{card.value}</td>
                    <td>{card.comment || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    )
  }

  if (document.format === 'DICOM') {
    return (
      <section className="file-viewer scientific-viewer" aria-label={`${file.name} DICOM görünümü`}>
        {document.image && <DicomCanvas image={document.image} />}
        {document.hasSensitiveTags && (
          <div className="analysis-toolbar">
            <span className="truncated-warning">
              Hasta kimlik alanları gizlilik amacıyla maskelendi (hiçbir ağ isteği yapılmaz).
            </span>
            <button type="button" onClick={() => setShowSensitive((prev) => !prev)}>
              {showSensitive ? 'Hasta Bilgilerini Gizle' : 'Göster'}
            </button>
          </div>
        )}
        <div className="analysis-table-wrap">
          <table className="analysis-table">
            <thead>
              <tr>
                <th>Etiket</th>
                <th>VR</th>
                <th>Ad</th>
                <th>Değer</th>
              </tr>
            </thead>
            <tbody>
              {document.tags.map((item) => (
                <tr key={item.tag}>
                  <td className="mono-cell">{item.tag}</td>
                  <td>{item.vr}</td>
                  <td>{item.name}</td>
                  <td>
                    {item.sensitive && showSensitive
                      ? (item.unmaskedValue ?? item.value)
                      : item.value}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    )
  }

  if (document.format === 'NumPy') {
    return (
      <section className="file-viewer scientific-viewer" aria-label={`${file.name} NumPy görünümü`}>
        <div className="analysis-table-wrap">
          <table className="analysis-table">
            <thead>
              <tr>
                <th>Ad</th>
                <th>Şekil</th>
                <th>Dtype</th>
                <th>Sıra</th>
                <th>İlk Değerler / Uyarı</th>
              </tr>
            </thead>
            <tbody>
              {document.arrays.map((arr) => (
                <tr key={arr.name}>
                  <td className="mono-cell">{arr.name}</td>
                  <td>[{arr.shape.join(', ')}]</td>
                  <td className="mono-cell">{arr.dtype}</td>
                  <td>{arr.fortranOrder ? 'Fortran' : 'C'}</td>
                  <td className="mono-cell">
                    {arr.warning ??
                      (arr.previewValues.length > 0
                        ? arr.previewValues.join(', ')
                        : `${arr.totalElements} eleman`)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    )
  }

  if (document.format === 'MATLAB') {
    return (
      <section
        className="file-viewer scientific-viewer"
        aria-label={`${file.name} MATLAB görünümü`}
      >
        <p>
          MATLAB {document.version}
          {document.description ? ` — ${document.description}` : ''}
        </p>
        <div className="analysis-table-wrap">
          <table className="analysis-table">
            <thead>
              <tr>
                <th>Değişken</th>
                <th>Sınıf</th>
                <th>Boyutlar</th>
                <th>İlk Değerler</th>
              </tr>
            </thead>
            <tbody>
              {document.variables.map((v, index) => (
                <tr key={`${v.name}-${index}`}>
                  <td className="mono-cell">{v.name}</td>
                  <td>{v.className}</td>
                  <td>[{v.dimensions.join(' × ')}]</td>
                  <td className="mono-cell">
                    {v.previewValues.length > 0 ? v.previewValues.join(', ') : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    )
  }

  return (
    <section className="file-viewer scientific-viewer" aria-label={`${file.name} bilimsel veri`}>
      <p>
        Biçim: {document.format} ({document.version ?? 'bilinmiyor'})
      </p>
      {document.truncated && (
        <p className="truncated-warning" role="status">
          Ağaç 500 düğümle sınırlandırıldı.
        </p>
      )}
      {document.globalAttributes.length > 0 && (
        <dl className="analysis-meta-list">
          {document.globalAttributes.map((attr, index) => (
            <div key={`${attr.name}-${index}`}>
              <dt>{attr.name}</dt>
              <dd>{attr.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="analysis-table-wrap">
        <table className="analysis-table">
          <thead>
            <tr>
              <th>Yol</th>
              <th>Tür</th>
              <th>Şekil</th>
              <th>Veri Tipi</th>
              <th>Öznitelikler</th>
              <th>İlk Değerler</th>
            </tr>
          </thead>
          <tbody>
            {document.nodes.map((node) => (
              <tr key={node.path}>
                <td className="mono-cell">{node.path}</td>
                <td>{node.nodeType}</td>
                <td>{node.shape.length > 0 ? `[${node.shape.join(' × ')}]` : '—'}</td>
                <td>{node.dtype ?? '—'}</td>
                <td>
                  {node.attributes.length > 0
                    ? node.attributes.map((a) => `${a.name}=${a.value}`).join('; ')
                    : '—'}
                </td>
                <td className="mono-cell">
                  {node.previewValues.length > 0 ? node.previewValues.join(', ') : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
