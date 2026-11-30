import { describe, expect, it } from 'vitest'
import { KEYS } from '@/ports/storage'
import { createMemoryStorage } from '@/ports/storage-fake'
import { DEFAULT_PREVIEW_STATE, loadPreviewState, savePreviewState } from './preview-state'

function backupKeys(storage: ReturnType<typeof createMemoryStorage>): string[] {
  const keys: string[] = []
  for (let index = 0; index < storage.web.length; index += 1) {
    const key = storage.web.key(index)
    if (key?.startsWith('rutin:backup:')) keys.push(key)
  }
  return keys
}

describe('loadPreviewState (129)', () => {
  it('returns the default when nothing is stored', () => {
    expect(loadPreviewState(createMemoryStorage())).toEqual(DEFAULT_PREVIEW_STATE)
  })

  it('defaults to the real clock and holds nothing but the offset', () => {
    expect(DEFAULT_PREVIEW_STATE).toEqual({ offsetMs: 0 })
  })

  it('returns what savePreviewState stored', () => {
    const storage = createMemoryStorage()
    savePreviewState(storage, { offsetMs: 3_600_000 })
    expect(loadPreviewState(storage)).toEqual({ offsetMs: 3_600_000 })
  })

  it('stores only the offset under rutin:preview', () => {
    const storage = createMemoryStorage()
    savePreviewState(storage, { offsetMs: -60_000 })
    expect(JSON.parse(storage.web.getItem(KEYS.preview) ?? 'null')).toEqual({ offsetMs: -60_000 })
  })

  it('reads a state seeded as raw JSON', () => {
    const raw = JSON.stringify({ offsetMs: 5000 })
    expect(loadPreviewState(createMemoryStorage({ [KEYS.preview]: raw }))).toEqual({
      offsetMs: 5000,
    })
  })

  it('still reads a state stored by iteration 1 with a direction and keeps the offset', () => {
    const raw = JSON.stringify({ offsetMs: 5000, direction: 'skymning' })
    expect(loadPreviewState(createMemoryStorage({ [KEYS.preview]: raw }))).toEqual({
      offsetMs: 5000,
    })
  })

  it.each([
    ['corrupt JSON', '{oops'],
    ['a non-finite offset', '{"offsetMs":1e999}'],
    ['a non-numeric offset', JSON.stringify({ offsetMs: 'soon' })],
    ['a missing offset', JSON.stringify({ direction: 'skog' })],
  ])('falls back to the default for %s and writes no backup', (_name, raw) => {
    const storage = createMemoryStorage({ [KEYS.preview]: raw })
    expect(loadPreviewState(storage)).toEqual(DEFAULT_PREVIEW_STATE)
    expect(backupKeys(storage)).toEqual([])
  })

  it('returns a state that does not alias the default object', () => {
    const state = loadPreviewState(createMemoryStorage())
    expect(state).toEqual(DEFAULT_PREVIEW_STATE)
    expect(DEFAULT_PREVIEW_STATE).toEqual({ offsetMs: 0 })
  })
})
