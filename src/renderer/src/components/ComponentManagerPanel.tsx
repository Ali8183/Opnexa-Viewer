import { useCallback, useEffect, useState } from 'react'
import type { OptionalComponentId, OptionalComponentStatus } from '../../../shared/types'

export function ComponentManagerPanel({ onClose }: { onClose: () => void }): React.JSX.Element {
  const [components, setComponents] = useState<OptionalComponentStatus[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async (): Promise<void> => {
    setLoading(true)
    setError(null)
    try {
      setComponents(await window.api.getComponentStatuses())
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Bileşen durumu okunamadı.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    void window.api
      .getComponentStatuses()
      .then((statuses) => {
        if (active) setComponents(statuses)
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : 'Bileşen durumu okunamadı.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const remove = useCallback(
    async (componentId: OptionalComponentId): Promise<void> => {
      setError(null)
      try {
        await window.api.removeComponent(componentId)
        await refresh()
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Bileşen kaldırılamadı.')
      }
    },
    [refresh]
  )

  return (
    <section className="components-panel" role="dialog" aria-label="Bileşenler">
      <header className="components-panel-heading">
        <h2>Bileşenler</h2>
        <button type="button" onClick={onClose}>
          Kapat
        </button>
      </header>
      {loading && <p role="status">Bileşen durumu okunuyor…</p>}
      {error && <p role="alert">{error}</p>}
      {!loading &&
        components.map((component) => (
          <section className="component-row" key={component.id}>
            <div>
              <strong>{component.name}</strong>
              <p>
                {component.configured ? (
                  <>
                    Sürüm {component.version} ·{' '}
                    {component.installed
                      ? 'Kurulu'
                      : `Kurulu değil (~${Math.ceil(component.sizeBytes / (1024 * 1024))} MB)`}
                  </>
                ) : (
                  'Bu platform için yapılandırılmadı.'
                )}
              </p>
            </div>
            {component.installed && (
              <button type="button" onClick={() => void remove(component.id)}>
                Kaldır
              </button>
            )}
          </section>
        ))}
      <p className="components-hint">
        İsteğe bağlı bileşenler, desteklenmeyen Office belgeleri, gelişmiş görseller, ses/video
        dönüştürme veya EPS/PS belgeleri açıldığında indirilebilir.
      </p>
    </section>
  )
}
