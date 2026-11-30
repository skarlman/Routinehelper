import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import type { Clock } from './clock'
import { KEYS, MAX_BACKUPS, createWebStorage } from './storage'
import { createMemoryStorage, fakeWebStorage } from './storage-fake'

const schema = z.object({ n: z.number() })
const KEY = KEYS.person('person-1')

function keysOf(web: Storage): string[] {
  const keys: string[] = []
  for (let index = 0; index < web.length; index += 1) {
    const key = web.key(index)
    if (key !== null) keys.push(key)
  }
  return keys
}
const backupKeys = (web: Storage) => keysOf(web).filter((key) => key.startsWith('rutin:backup:'))
const backupTimestamps = (web: Storage) =>
  backupKeys(web)
    .map((key) => Number(key.slice('rutin:backup:'.length)))
    .sort((a, b) => a - b)

/** A clock the test moves by hand. */
function movableClock(start: number): Clock & { set(ms: number): void } {
  let current = start
  return {
    now: () => new Date(current),
    set(ms) {
      current = ms
    },
  }
}

function setup(initial?: Record<string, string>, start = 1_000_000) {
  const web = fakeWebStorage(initial)
  const clock = movableClock(start)
  const events = new EventTarget()
  const storage = createWebStorage(web, clock, events)
  return { web, clock, events, storage }
}

/** Dispatches a `storage` event the way a browser does for a change made by another tab. */
function storageEvent(events: EventTarget, key: string | null, area: Storage | null): void {
  const event = new StorageEvent('storage', { key })
  // jsdom refuses a fake as storageArea in the constructor, so it is set afterwards.
  Object.defineProperty(event, 'storageArea', { value: area })
  events.dispatchEvent(event)
}

describe('readRaw (98)', () => {
  it('reports a missing key as missing', () => {
    const { storage } = setup()

    expect(storage.readRaw(KEY)).toEqual({ state: 'missing' })
  })

  it('reports invalid JSON as corrupt', () => {
    const { storage } = setup({ [KEY]: '{not json' })

    expect(storage.readRaw(KEY)).toEqual({ state: 'corrupt' })
  })

  it('returns the parsed value without validating it', () => {
    const { storage } = setup({ [KEY]: '{"n":"not a number","extra":true}' })

    expect(storage.readRaw(KEY)).toEqual({
      state: 'ok',
      value: { n: 'not a number', extra: true },
    })
  })

  it('never writes a backup, not even for a corrupt value', () => {
    const { web, storage } = setup({ [KEY]: '{not json' })

    storage.readRaw(KEY)

    expect(backupKeys(web)).toEqual([])
  })

  it('returns a value that is only kept in memory after a failed write', () => {
    const { web, storage } = setup()
    web.failWrites(true)
    storage.write(KEY, { n: 1 })

    expect(storage.readRaw(KEY)).toEqual({ state: 'ok', value: { n: 1 } })
  })
})

describe('backUp (98)', () => {
  it('copies the raw string byte for byte to rutin:backup:<timestamp>', () => {
    const raw = '{ "n":   1 }'
    const { web, storage } = setup({ [KEY]: raw }, 1_234_567)

    storage.backUp(KEY)

    expect(web.getItem(KEYS.backup(1_234_567))).toBe(raw)
  })

  it('copies a corrupt value too', () => {
    const { web, storage } = setup({ [KEY]: '{not json' }, 5)

    storage.backUp(KEY)

    expect(web.getItem(KEYS.backup(5))).toBe('{not json')
  })

  it('leaves the original in place', () => {
    const { web, storage } = setup({ [KEY]: '{"n":1}' })

    storage.backUp(KEY)

    expect(web.getItem(KEY)).toBe('{"n":1}')
  })

  it('writes nothing for a missing key', () => {
    const { web, storage } = setup()

    storage.backUp(KEY)

    expect(backupKeys(web)).toEqual([])
  })

  it('gives two backups made at the same moment two different keys', () => {
    const { web, storage } = setup({ [KEY]: '{"n":1}' })

    storage.backUp(KEY)
    storage.backUp(KEY)

    expect(backupKeys(web)).toHaveLength(2)
  })

  it('does not throw when the backup cannot be written', () => {
    const { web, storage } = setup({ [KEY]: '{"n":1}' })
    web.failWrites(true)

    expect(() => {
      storage.backUp(KEY)
    }).not.toThrow()
  })
})

describe('at most five backups are kept (99)', () => {
  it('keeps five as the limit', () => {
    expect(MAX_BACKUPS).toBe(5)
  })

  it('removes the oldest backup when a sixth is written with backUp', () => {
    const { web, clock, storage } = setup({ [KEY]: '{"n":1}' })

    for (let step = 1; step <= 6; step += 1) {
      clock.set(step * 1000)
      storage.backUp(KEY)
    }

    expect(backupTimestamps(web)).toEqual([2000, 3000, 4000, 5000, 6000])
  })

  it('removes the oldest backup when an unreadable value is backed up by read', () => {
    const initial: Record<string, string> = { [KEY]: '{not json' }
    for (let step = 1; step <= 5; step += 1)
      initial[KEYS.backup(step * 100)] = `old ${String(step)}`
    const { web, storage } = setup(initial, 10_000)

    storage.read(KEY, schema)

    expect(backupTimestamps(web)).toEqual([200, 300, 400, 500, 10_000])
  })

  it('keeps the new backup and the four newest others when the clock is behind them', () => {
    const initial: Record<string, string> = { [KEY]: '{"n":1}' }
    for (const timestamp of [90_000, 80_000, 70_000, 60_000, 50_000]) {
      initial[KEYS.backup(timestamp)] = `old ${String(timestamp)}`
    }
    const { web, storage } = setup(initial, 1_000)

    storage.backUp(KEY)

    // The new key sorts after every existing one, so it is never the one that is removed.
    expect(backupTimestamps(web)).toEqual([60_000, 70_000, 80_000, 90_000, 90_001])
  })

  it('leaves every other key alone while pruning', () => {
    const initial: Record<string, string> = {
      [KEY]: '{"n":1}',
      [KEYS.settings]: '{}',
      [KEYS.preview]: '{}',
      'other:key': 'keep',
    }
    for (let step = 1; step <= 5; step += 1) initial[KEYS.backup(step)] = 'old'
    const { web, storage } = setup(initial, 100)

    storage.backUp(KEY)

    expect(
      keysOf(web)
        .filter((key) => !key.startsWith('rutin:backup:'))
        .sort(),
    ).toEqual([KEY, KEYS.preview, KEYS.settings, 'other:key'].sort())
  })

  it('does nothing to the backups below the limit', () => {
    const { web, clock, storage } = setup({ [KEY]: '{"n":1}' })

    for (let step = 1; step <= 5; step += 1) {
      clock.set(step * 1000)
      storage.backUp(KEY)
    }

    expect(backupKeys(web)).toHaveLength(5)
  })
})

describe('onExternalChange (100)', () => {
  const listenerFor = (storage: ReturnType<typeof setup>['storage']) => {
    const listener = vi.fn()
    storage.onExternalChange(listener)
    return listener
  }

  it.each([KEYS.settings, KEYS.people, KEYS.person('person-1'), KEYS.session('person-1')])(
    'calls the listener for a change of %s made by another tab',
    (key) => {
      const { web, events, storage } = setup()
      const listener = listenerFor(storage)

      storageEvent(events, key, web)

      expect(listener).toHaveBeenCalledTimes(1)
    },
  )

  it('calls the listener when the storage was cleared (key null)', () => {
    const { web, events, storage } = setup()
    const listener = listenerFor(storage)

    storageEvent(events, null, web)

    expect(listener).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['a backup', KEYS.backup(123)],
    ['the preview state', KEYS.preview],
    ['a key of another app', 'other:key'],
    ['a key that only looks similar', 'xrutin:v1:settings'],
  ])('does not call the listener for %s', (_name, key) => {
    const { web, events, storage } = setup()
    const listener = listenerFor(storage)

    storageEvent(events, key, web)

    expect(listener).not.toHaveBeenCalled()
  })

  it('does not call the listener for another storage area', () => {
    const { events, storage } = setup()
    const listener = listenerFor(storage)

    storageEvent(events, KEYS.settings, fakeWebStorage())

    expect(listener).not.toHaveBeenCalled()
  })

  it('does not call the listener for an event without a storage area', () => {
    const { events, storage } = setup()
    const listener = listenerFor(storage)

    storageEvent(events, KEYS.settings, null)

    expect(listener).not.toHaveBeenCalled()
  })

  it('calls every subscribed listener', () => {
    const { web, events, storage } = setup()
    const first = listenerFor(storage)
    const second = listenerFor(storage)

    storageEvent(events, KEYS.settings, web)

    expect(first).toHaveBeenCalledTimes(1)
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('stops calling a listener after it is unsubscribed', () => {
    const { web, events, storage } = setup()
    const listener = vi.fn()
    const unsubscribe = storage.onExternalChange(listener)

    unsubscribe()
    storageEvent(events, KEYS.settings, web)

    expect(listener).not.toHaveBeenCalled()
  })

  it('writes nothing in response to the event', () => {
    const { web, events, storage } = setup({ [KEYS.settings]: '{"x":1}' })
    const setItem = vi.spyOn(web, 'setItem')
    const removeItem = vi.spyOn(web, 'removeItem')
    storage.onExternalChange(() => undefined)

    storageEvent(events, KEYS.settings, web)

    expect(setItem).not.toHaveBeenCalled()
    expect(removeItem).not.toHaveBeenCalled()
  })

  it('can be subscribed to when the storage was created without an event source', () => {
    const storage = createWebStorage(fakeWebStorage(), { now: () => new Date(0) })

    const unsubscribe = storage.onExternalChange(() => undefined)

    expect(() => {
      unsubscribe()
    }).not.toThrow()
  })
})

describe('createMemoryStorage: externalChange (100)', () => {
  it('sets the raw value as another tab would and notifies the listeners', () => {
    const memory = createMemoryStorage()
    const listener = vi.fn()
    memory.onExternalChange(listener)

    memory.externalChange(KEYS.settings, '{ "pretty": true }')

    expect(memory.web.getItem(KEYS.settings)).toBe('{ "pretty": true }')
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('removes the value when given null and notifies the listeners', () => {
    const memory = createMemoryStorage({ [KEYS.settings]: '{}' })
    const listener = vi.fn()
    memory.onExternalChange(listener)

    memory.externalChange(KEYS.settings, null)

    expect(memory.web.getItem(KEYS.settings)).toBeNull()
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('lets read see the new value', () => {
    const memory = createMemoryStorage({ [KEY]: '{"n":1}' })

    memory.externalChange(KEY, '{"n":2}')

    expect(memory.read(KEY, schema)).toEqual({ n: 2 })
  })

  it('does not notify a listener that was unsubscribed', () => {
    const memory = createMemoryStorage()
    const listener = vi.fn()
    memory.onExternalChange(listener)()

    memory.externalChange(KEYS.settings, '{}')

    expect(listener).not.toHaveBeenCalled()
  })

  it('does not notify for keys the real port ignores', () => {
    const memory = createMemoryStorage()
    const listener = vi.fn()
    memory.onExternalChange(listener)

    memory.externalChange(KEYS.backup(1), 'raw')

    expect(listener).not.toHaveBeenCalled()
  })
})
