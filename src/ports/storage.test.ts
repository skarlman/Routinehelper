import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import type { Clock } from './clock'
import { KEYS, createWebStorage } from './storage'
import { createMemoryStorage, fakeWebStorage, type FakeWebStorage } from './storage-fake'

const schema = z.object({ n: z.number() })
const KEY = 'rutin:v1:thing'
const NOW = new Date(2026, 10, 23, 7, 0, 0)
const clock: Clock = { now: () => NOW }
const BACKUP_KEY = KEYS.backup(NOW.getTime())

function keysOf(web: Storage): string[] {
  const keys: string[] = []
  for (let index = 0; index < web.length; index += 1) {
    const key = web.key(index)
    if (key !== null) keys.push(key)
  }
  return keys
}

const backupKeys = (web: Storage) => keysOf(web).filter((key) => key.startsWith('rutin:backup:'))

function setup(initial?: Record<string, string>): {
  web: FakeWebStorage
  storage: ReturnType<typeof createWebStorage>
} {
  const web = fakeWebStorage(initial)
  return { web, storage: createWebStorage(web, clock) }
}

describe('fakeWebStorage', () => {
  it('stores and returns values and counts them', () => {
    const web = fakeWebStorage()
    expect(web.getItem('a')).toBeNull()
    web.setItem('a', '1')
    expect(web.getItem('a')).toBe('1')
    expect(web.length).toBe(1)
  })

  it('starts with the initial values', () => {
    const web = fakeWebStorage({ a: '1', b: '2' })
    expect(web.length).toBe(2)
    expect(web.getItem('b')).toBe('2')
  })

  it('throws a QuotaExceededError on setItem while failWrites is on', () => {
    const web = fakeWebStorage()
    web.failWrites(true)
    expect(() => {
      web.setItem('a', '1')
    }).toThrow(expect.objectContaining({ name: 'QuotaExceededError' }))
    web.failWrites(false)
    web.setItem('a', '1')
    expect(web.getItem('a')).toBe('1')
  })
})

describe('createMemoryStorage', () => {
  it('reads raw values it was seeded with', () => {
    const memory = createMemoryStorage({ [KEY]: JSON.stringify({ n: 2 }) })
    expect(memory.read(KEY, schema)).toEqual({ n: 2 })
  })

  it('exposes the underlying fake as web', () => {
    const memory = createMemoryStorage()
    memory.write(KEY, { n: 3 })
    expect(memory.web.getItem(KEY)).toBe('{"n":3}')
  })
})

describe('createWebStorage: reading and writing', () => {
  it('returns what was written', () => {
    const { storage } = setup()
    storage.write(KEY, { n: 1 })
    expect(storage.read(KEY, schema)).toEqual({ n: 1 })
  })

  it('stores the value as JSON in the web storage', () => {
    const { web, storage } = setup()
    storage.write(KEY, { n: 1 })
    expect(web.getItem(KEY)).toBe('{"n":1}')
  })

  it('returns null for a missing key without writing a backup', () => {
    const { web, storage } = setup()
    expect(storage.read(KEY, schema)).toBeNull()
    expect(backupKeys(web)).toEqual([])
  })

  it('removes a key', () => {
    const { web, storage } = setup()
    storage.write(KEY, { n: 1 })
    storage.remove(KEY)
    expect(storage.read(KEY, schema)).toBeNull()
    expect(web.getItem(KEY)).toBeNull()
  })

  it('removes every rutin: key including backups and leaves other keys', () => {
    const { web, storage } = setup({
      'rutin:v1:settings': '{}',
      'rutin:v1:person:x': '{}',
      'rutin:backup:123': 'raw',
      'rutin:preview': '{}',
      'other:key': 'keep',
      'xrutin:v1': 'keep too',
    })
    storage.removeAll('rutin:')
    expect(keysOf(web).sort()).toEqual(['other:key', 'xrutin:v1'])
  })

  it('also forgets values kept in memory after a failed write when removing everything', () => {
    const { web, storage } = setup()
    web.failWrites(true)
    storage.write(KEY, { n: 1 })
    storage.removeAll('rutin:')
    expect(storage.read(KEY, schema)).toBeNull()
  })
})

describe('createWebStorage: unreadable values (criterion 98)', () => {
  it('returns null for corrupt JSON and copies the raw string to a backup key', () => {
    const { web, storage } = setup({ [KEY]: '{not json' })
    expect(storage.read(KEY, schema)).toBeNull()
    expect(web.getItem(BACKUP_KEY)).toBe('{not json')
  })

  it('returns null for a schema failure and copies the raw string to a backup key', () => {
    const { web, storage } = setup({ [KEY]: '{"n":"text"}' })
    expect(storage.read(KEY, schema)).toBeNull()
    expect(web.getItem(BACKUP_KEY)).toBe('{"n":"text"}')
  })

  it('keeps the unreadable original in place', () => {
    const { web, storage } = setup({ [KEY]: '{not json' })
    storage.read(KEY, schema)
    expect(web.getItem(KEY)).toBe('{not json')
  })

  it('gives two unreadable values read at the same time two different backup keys', () => {
    const { web, storage } = setup({ 'rutin:v1:a': '{bad a', 'rutin:v1:b': '{bad b' })
    storage.read('rutin:v1:a', schema)
    storage.read('rutin:v1:b', schema)
    const keys = backupKeys(web)
    expect(new Set(keys).size).toBe(2)
    expect(keys.map((key) => web.getItem(key)).sort()).toEqual(['{bad a', '{bad b'])
  })

  it('does not write a backup when backup is false', () => {
    const { web, storage } = setup({ [KEY]: '{not json' })
    expect(storage.read(KEY, schema, { backup: false })).toBeNull()
    expect(backupKeys(web)).toEqual([])
  })

  it('does not write a backup for a valid value', () => {
    const { web, storage } = setup({ [KEY]: '{"n":1}' })
    expect(storage.read(KEY, schema)).toEqual({ n: 1 })
    expect(backupKeys(web)).toEqual([])
  })

  it('does not throw when the backup itself cannot be written', () => {
    const { web, storage } = setup({ [KEY]: '{not json' })
    web.failWrites(true)
    expect(() => storage.read(KEY, schema)).not.toThrow()
    expect(storage.read(KEY, schema)).toBeNull()
  })
})

describe('createWebStorage: write failure (criterion 103)', () => {
  it('does not throw when the storage rejects the write', () => {
    const { web, storage } = setup()
    web.failWrites(true)
    expect(() => {
      storage.write(KEY, { n: 1 })
    }).not.toThrow()
  })

  it('returns the value from memory after a failed write', () => {
    const { web, storage } = setup()
    web.failWrites(true)
    storage.write(KEY, { n: 1 })
    expect(storage.read(KEY, schema)).toEqual({ n: 1 })
    expect(web.getItem(KEY)).toBeNull()
  })

  it('calls the write-failure listeners', () => {
    const { web, storage } = setup()
    const first = vi.fn()
    const second = vi.fn()
    storage.onWriteFailure(first)
    storage.onWriteFailure(second)
    web.failWrites(true)
    storage.write(KEY, { n: 1 })
    expect(first).toHaveBeenCalledTimes(1)
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('does not call the listeners when the write succeeds', () => {
    const { storage } = setup()
    const listener = vi.fn()
    storage.onWriteFailure(listener)
    storage.write(KEY, { n: 1 })
    expect(listener).not.toHaveBeenCalled()
  })

  it('stops calling a listener after it is unsubscribed', () => {
    const { web, storage } = setup()
    const listener = vi.fn()
    const unsubscribe = storage.onWriteFailure(listener)
    web.failWrites(true)
    storage.write(KEY, { n: 1 })
    unsubscribe()
    storage.write(KEY, { n: 2 })
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('keeps the latest value in memory across several failed writes', () => {
    const { web, storage } = setup()
    web.failWrites(true)
    storage.write(KEY, { n: 1 })
    storage.write(KEY, { n: 2 })
    expect(storage.read(KEY, schema)).toEqual({ n: 2 })
  })
})
