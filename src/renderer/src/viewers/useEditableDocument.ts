import { useCallback, useEffect, useState } from 'react'
import type { FileInfo, SaveFileResult, ViewerContent } from '../../../shared/types'

/** Metin tabanlı görüntüleyiciler için ortak düzenleme, geri alma ve atomik kayıt kancası. */
export function useEditableTextDocument(options: {
  file: FileInfo
  initialText: string
  encodeOnSave?: (text: string) => ViewerContent
  onDirtyChange?: (dirty: boolean) => void
  onFileSaved?: (result: SaveFileResult, updatedContent?: ViewerContent) => void
}): {
  editing: boolean
  setEditing: React.Dispatch<React.SetStateAction<boolean>>
  savedText: string
  draftText: string
  setDraftText: (value: string) => void
  dirty: boolean
  saving: boolean
  saveError: string | null
  savedFeedback: boolean
  setSavedFeedback: (value: boolean) => void
  performSave: (targetPath?: string) => Promise<void>
  handleSaveAs: () => Promise<void>
  handleRevert: () => void
} {
  const { file, initialText, encodeOnSave, onDirtyChange, onFileSaved } = options
  const [editing, setEditing] = useState(false)
  const [savedText, setSavedText] = useState(initialText)
  const [draftText, setDraftText] = useState(initialText)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [savedFeedback, setSavedFeedback] = useState(false)

  const dirty = draftText !== savedText

  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])

  const performSave = useCallback(
    async (targetPath?: string): Promise<void> => {
      if (saving) return
      setSaving(true)
      setSaveError(null)
      setSavedFeedback(false)
      try {
        const destination = targetPath ?? file.path
        const result = await window.api.saveTextFile(destination, draftText)
        if (destination === file.path) {
          setSavedText(draftText)
          setSavedFeedback(true)
          onDirtyChange?.(false)
        }
        const updatedContent = encodeOnSave ? encodeOnSave(draftText) : draftText
        onFileSaved?.(result, destination === file.path ? updatedContent : undefined)
      } catch (cause) {
        setSaveError(cause instanceof Error ? cause.message : 'Dosya kaydedilemedi.')
      } finally {
        setSaving(false)
      }
    },
    [draftText, encodeOnSave, file.path, onDirtyChange, onFileSaved, saving]
  )

  const handleSaveAs = useCallback(async (): Promise<void> => {
    const picked = await window.api.pickSaveAsPath(file.path, file.extension)
    if (picked.canceled || !picked.filePath) return
    await performSave(picked.filePath)
  }, [file.extension, file.path, performSave])

  const handleRevert = useCallback((): void => {
    setDraftText(savedText)
    setSaveError(null)
    setSavedFeedback(false)
    onDirtyChange?.(false)
  }, [onDirtyChange, savedText])

  useEffect(() => {
    const onSaveEvent = (event: Event): void => {
      const detail = (event as CustomEvent<{ path?: string }>).detail
      if (detail?.path === file.path && dirty) {
        void performSave()
      }
    }
    window.addEventListener('opnexa:save-active', onSaveEvent)
    return () => window.removeEventListener('opnexa:save-active', onSaveEvent)
  }, [dirty, file.path, performSave])

  return {
    editing,
    setEditing,
    savedText,
    draftText,
    setDraftText: (value: string) => {
      setDraftText(value)
      setSavedFeedback(false)
    },
    dirty,
    saving,
    saveError,
    savedFeedback,
    setSavedFeedback,
    performSave,
    handleSaveAs,
    handleRevert
  }
}
