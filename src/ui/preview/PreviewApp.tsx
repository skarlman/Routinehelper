import { useMemo, useState } from 'react'
import { offsetClock, type Clock } from '@/ports/clock'
import type { FilePort } from '@/ports/files'
import type { HistoryPort } from '@/ports/history'
import type { SoundPort } from '@/ports/sound'
import { KEYS, type StoragePort } from '@/ports/storage'
import type { WakeLockPort } from '@/ports/wake-lock'
import { App } from '../App'
import { PreviewPanel } from './PreviewPanel'
import {
  DEFAULT_PREVIEW_STATE,
  loadPreviewState,
  savePreviewState,
  type PreviewState,
} from './preview-state'

export interface PreviewAppProps {
  storage: StoragePort
  /** The real clock; the panel's offset is applied on top of it. */
  baseClock: Clock
  sound: SoundPort
  wakeLock: WakeLockPort
  files: FilePort
  history: HistoryPort
  newId?: () => string
  /** The art manifest, passed on to the app. */
  art?: readonly string[]
}

/** The app plus the "Förhandsvisning" panel (time travel, quick jumps, "Börja om").
 * Only loaded in dev builds or when VITE_PREVIEW_PANEL is set. */
export function PreviewApp({ storage, baseClock, ...app }: PreviewAppProps) {
  const [preview, setPreview] = useState(() => loadPreviewState(storage))
  // Bumped by "Börja om": the app starts over from the emptied storage.
  const [generation, setGeneration] = useState(0)
  const clock = useMemo(
    () => offsetClock(baseClock, preview.offsetMs),
    [baseClock, preview.offsetMs],
  )

  const update = (next: PreviewState) => {
    setPreview(next)
    savePreviewState(storage, next)
  }

  const startOver = () => {
    storage.removeAll(KEYS.prefix)
    setPreview(DEFAULT_PREVIEW_STATE)
    setGeneration((current) => current + 1)
  }

  return (
    <>
      <PreviewPanel
        storage={storage}
        baseClock={baseClock}
        clock={clock}
        preview={preview}
        onChange={update}
        onStartOver={startOver}
      />
      <App key={generation} storage={storage} clock={clock} {...app} />
    </>
  )
}
