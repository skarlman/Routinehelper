import type { z } from 'zod'
import type { Clock } from './clock'

const PREFIX = 'rutin:'
/** The versioned keys of the app's data. A change to one of them in another tab concerns
 * this one. */
const SYNCED_PREFIX = `${PREFIX}v1:`
const BACKUP_PREFIX = `${PREFIX}backup:`

/** Storage keys (product spec). Everything the app stores starts with "rutin:". */
export const KEYS = {
  prefix: PREFIX,
  settings: `${SYNCED_PREFIX}settings`,
  people: `${SYNCED_PREFIX}people`,
  person: (id: string) => `${SYNCED_PREFIX}person:${id}`,
  session: (id: string) => `${SYNCED_PREFIX}session:${id}`,
  backup: (timestamp: number) => `${BACKUP_PREFIX}${String(timestamp)}`,
  preview: `${PREFIX}preview`,
} as const

/** A corrupt value must not fill the quota over time: only the newest backups are kept. */
export const MAX_BACKUPS = 5

/** A stored value as JSON, before any validation. */
export type RawValue = { state: 'missing' } | { state: 'corrupt' } | { state: 'ok'; value: unknown }

function parseJson(raw: string): RawValue {
  try {
    return { state: 'ok', value: JSON.parse(raw) as unknown }
  } catch {
    return { state: 'corrupt' }
  }
}

/** Where `storage` events come from (the window). */
export type StorageEvents = Pick<Window, 'addEventListener' | 'removeEventListener'>

export interface ReadOptions {
  /** Copy an unreadable raw value to `rutin:backup:<timestamp>` first. Default true. */
  backup?: boolean
}

/** The only way the app persists data. Never throws. */
export interface StoragePort {
  /** The parsed value, or null when the key is missing or its value is unreadable (invalid
   * JSON or schema failure). An unreadable value is backed up unless `backup` is false. */
  read<T>(key: string, schema: z.ZodType<T>, options?: ReadOptions): T | null
  /** The value as parsed JSON, without validation and without a backup: untrusted. */
  readRaw(key: string): RawValue
  /** Copies the key's raw value to `rutin:backup:<timestamp>` and keeps only the
   * `MAX_BACKUPS` newest backups. False when the storage did not take the copy: the caller
   * must then leave the original where it is. True for a missing key (nothing to lose). */
  backUp(key: string): boolean
  /** Stores the value as JSON. If the underlying storage rejects the write (quota, disabled),
   * the value is kept in memory for the session, later reads return it, and the write-failure
   * listeners are called. */
  write(key: string, value: unknown): void
  remove(key: string): void
  /** Removes every key that starts with `prefix`. */
  removeAll(prefix: string): void
  /** Subscribes to write failures; returns the unsubscribe function. */
  onWriteFailure(listener: () => void): () => void
  /** Subscribes to changes of `rutin:v1:*` keys made by another tab or the installed app;
   * returns the unsubscribe function. The listener must not write in response. */
  onExternalChange(listener: () => void): () => void
}

/** The real adapter over a Web Storage object (window.localStorage in the app). Backup
 * timestamps are `clock.now().getTime()`. `events` delivers the `storage` events of other
 * tabs; without it external changes are never reported. */
export function createWebStorage(web: Storage, clock: Clock, events?: StorageEvents): StoragePort {
  /** Raw values the Web Storage refused to take; they live for the session. */
  const memory = new Map<string, string>()
  const listeners = new Set<() => void>()
  const externalListeners = new Set<() => void>()

  try {
    events?.addEventListener('storage', (event) => {
      if (event.storageArea !== web) return
      // A null key means the whole storage was cleared.
      if (event.key !== null && !event.key.startsWith(SYNCED_PREFIX)) return
      for (const listener of externalListeners) listener()
    })
  } catch {
    // Without events the app still works; it just does not follow other tabs.
  }

  function getRaw(key: string): string | null {
    const kept = memory.get(key)
    if (kept !== undefined) return kept
    try {
      return web.getItem(key)
    } catch {
      return null
    }
  }

  /** False when the Web Storage rejected the write (quota exceeded or storage disabled). */
  function setRaw(key: string, raw: string): boolean {
    try {
      web.setItem(key, raw)
      memory.delete(key)
      return true
    } catch {
      memory.set(key, raw)
      return false
    }
  }

  function webKeys(): string[] {
    try {
      const keys: string[] = []
      for (let index = 0; index < web.length; index += 1) {
        const key = web.key(index)
        if (key !== null) keys.push(key)
      }
      return keys
    } catch {
      return []
    }
  }

  function notifyWriteFailure(): void {
    for (const listener of listeners) listener()
  }

  /** Every stored backup key with its timestamp, newest first. A key without a number is the
   * oldest. Copies that only live in memory are not counted: they must never push out a
   * stored one. */
  function backups(): { key: string; timestamp: number }[] {
    return webKeys()
      .filter((key) => key.startsWith(BACKUP_PREFIX))
      .map((key) => {
        const timestamp = Number(key.slice(BACKUP_PREFIX.length))
        return { key, timestamp: Number.isSafeInteger(timestamp) ? timestamp : -Infinity }
      })
      .sort((a, b) => b.timestamp - a.timestamp)
  }

  /** Unreadable data is never silently replaced: keep the raw value under a new backup key.
   * Room is made first, so that at most `MAX_BACKUPS` exist afterwards, and the new key sorts
   * after every existing one even when the clock is behind them: the backup just written is
   * never the one that is removed. False when the storage did not take the copy. */
  function backUp(raw: string): boolean {
    const existing = backups()
    for (const { key } of existing.slice(MAX_BACKUPS - 1)) remove(key)
    const newest = existing[0]?.timestamp ?? -Infinity
    let timestamp = Math.max(clock.now().getTime(), newest + 1)
    while (getRaw(KEYS.backup(timestamp)) !== null) timestamp += 1
    const stored = setRaw(KEYS.backup(timestamp), raw)
    if (!stored) notifyWriteFailure()
    return stored
  }

  function remove(key: string): void {
    memory.delete(key)
    try {
      web.removeItem(key)
    } catch {
      // Storage is unavailable: there is nothing stored to remove.
    }
  }

  return {
    read(key, schema, options) {
      const raw = getRaw(key)
      if (raw === null) return null
      const json = parseJson(raw)
      const result = json.state === 'ok' ? schema.safeParse(json.value) : undefined
      if (result?.success) return result.data
      if (options?.backup !== false) backUp(raw)
      return null
    },
    readRaw(key) {
      const raw = getRaw(key)
      return raw === null ? { state: 'missing' } : parseJson(raw)
    },
    backUp(key) {
      const raw = getRaw(key)
      return raw === null || backUp(raw)
    },
    write(key, value) {
      if (!setRaw(key, JSON.stringify(value))) notifyWriteFailure()
    },
    remove,
    removeAll(prefix) {
      for (const key of new Set([...webKeys(), ...memory.keys()])) {
        if (key.startsWith(prefix)) remove(key)
      }
    },
    onWriteFailure(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    onExternalChange(listener) {
      externalListeners.add(listener)
      return () => {
        externalListeners.delete(listener)
      }
    },
  }
}

/** Stands in when the browser refuses access to localStorage: reads nothing, rejects writes,
 * so the adapter keeps everything in memory and reports the write failure. */
const unavailableStorage: Storage = {
  length: 0,
  key: () => null,
  getItem: () => null,
  setItem: () => {
    throw new Error('Web Storage is unavailable')
  },
  removeItem: () => undefined,
  clear: () => undefined,
}

/** The app's storage: the adapter over the browser's localStorage, or an in-memory one for the
 * session when the browser refuses access to it. */
export function createBrowserStorage(clock: Clock): StoragePort {
  let web: Storage
  try {
    // Reading the property itself throws a SecurityError when storage is blocked.
    web = window.localStorage
  } catch {
    web = unavailableStorage
  }
  return createWebStorage(web, clock, window)
}
