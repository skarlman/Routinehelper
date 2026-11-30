import { systemClock } from './clock'
import { createWebStorage, type StoragePort } from './storage'

/** An in-memory Web Storage for tests. `failWrites(true)` makes setItem throw a
 * QuotaExceededError until switched off. */
export interface FakeWebStorage extends Storage {
  failWrites(fail: boolean): void
}

export function fakeWebStorage(initial?: Record<string, string>): FakeWebStorage {
  const items = new Map<string, string>(Object.entries(initial ?? {}))
  let failing = false
  return {
    get length() {
      return items.size
    },
    key: (index) => [...items.keys()][index] ?? null,
    getItem: (key) => items.get(key) ?? null,
    setItem(key, value) {
      if (failing) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
      items.set(key, value)
    },
    removeItem(key) {
      items.delete(key)
    },
    clear() {
      items.clear()
    },
    failWrites(fail) {
      failing = fail
    },
  }
}

/** An in-memory StoragePort for UI tests: the real adapter over a fakeWebStorage, with the
 * underlying fake exposed as `web` for seeding and inspecting raw values. */
export interface MemoryStoragePort extends StoragePort {
  web: FakeWebStorage
  /** Changes the raw value (null removes it) the way another tab would: the fake is changed
   * and the `storage` event is delivered to the port. */
  externalChange(key: string, raw: string | null): void
}

export function createMemoryStorage(initial?: Record<string, string>): MemoryStoragePort {
  const web = fakeWebStorage(initial)
  const events = new EventTarget()
  const port = createWebStorage(web, systemClock, events)
  return {
    ...port,
    web,
    externalChange(key, raw) {
      if (raw === null) web.removeItem(key)
      else web.setItem(key, raw)
      const event = new StorageEvent('storage', { key })
      // jsdom only accepts a real Storage in the constructor.
      Object.defineProperty(event, 'storageArea', { value: web })
      events.dispatchEvent(event)
    },
  }
}
