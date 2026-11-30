import '@/domain/zod-config'
import { z } from 'zod'
import { KEYS, type StoragePort } from '@/ports/storage'

/** Stored under `rutin:preview`. Development and e2e scaffolding. */
export interface PreviewState {
  offsetMs: number
}

export const DEFAULT_PREVIEW_STATE: PreviewState = { offsetMs: 0 }

/** The panel never moves the clock further than within the current week. */
const MAX_OFFSET_MS = 8 * 24 * 60 * 60 * 1000

const previewStateSchema: z.ZodType<PreviewState> = z.object({
  offsetMs: z.number().min(-MAX_OFFSET_MS).max(MAX_OFFSET_MS),
})

/** The stored state, or the default when missing or unreadable (dropped without a backup). */
export function loadPreviewState(storage: StoragePort): PreviewState {
  return storage.read(KEYS.preview, previewStateSchema, { backup: false }) ?? DEFAULT_PREVIEW_STATE
}

export function savePreviewState(storage: StoragePort, state: PreviewState): void {
  storage.write(KEYS.preview, state)
}
