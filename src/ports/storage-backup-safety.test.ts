import { describe, expect, it, vi } from 'vitest'
import { KEYS, createWebStorage } from './storage'
import { fakeWebStorage } from './storage-fake'

const KEY = KEYS.person('person-1')
const RAW = '{ "n":   1 }'

function backupValues(web: Storage): string[] {
  const values: string[] = []
  for (let index = 0; index < web.length; index += 1) {
    const key = web.key(index)
    if (key?.startsWith('rutin:backup:') === true) values.push(web.getItem(key) ?? '')
  }
  return values
}

function setup(initial: Record<string, string>, now: number) {
  const web = fakeWebStorage(initial)
  const storage = createWebStorage(web, { now: () => new Date(now) })
  return { web, storage }
}

/** Five backups made when the phone's clock was ahead of what it shows now. */
function withFiveLaterBackups(): Record<string, string> {
  const initial: Record<string, string> = { [KEY]: RAW }
  for (const timestamp of [90_000, 80_000, 70_000, 60_000, 50_000]) {
    initial[KEYS.backup(timestamp)] = `old ${String(timestamp)}`
  }
  return initial
}

describe('a backup that was just written is never the one that is removed (99)', () => {
  it('keeps the new backup when the clock is behind the existing backups', () => {
    const { web, storage } = setup(withFiveLaterBackups(), 1_000)

    storage.backUp(KEY)

    expect(backupValues(web)).toContain(RAW)
    expect(backupValues(web)).toHaveLength(5)
  })

  it('removes the oldest existing backup instead', () => {
    const { web, storage } = setup(withFiveLaterBackups(), 1_000)

    storage.backUp(KEY)

    expect(web.getItem(KEYS.backup(50_000))).toBeNull()
    expect(web.getItem(KEYS.backup(90_000))).toBe('old 90000')
  })

  it('keeps the new backup when read backs up an unreadable value with the clock behind', () => {
    const { web, storage } = setup({ ...withFiveLaterBackups(), [KEY]: '{nope' }, 1_000)

    storage.read(KEY, { safeParse: () => ({ success: false }) } as never)

    expect(backupValues(web)).toContain('{nope')
  })
})

describe('backUp reports whether the copy reached the storage (98)', () => {
  it('returns true when the backup was stored', () => {
    const { storage } = setup({ [KEY]: RAW }, 1_000)

    expect(storage.backUp(KEY)).toBe(true)
  })

  it('returns false when the storage rejects the backup', () => {
    const { web, storage } = setup({ [KEY]: RAW }, 1_000)
    web.failWrites(true)

    expect(storage.backUp(KEY)).toBe(false)
  })

  it('returns true for a missing key: there is nothing that could be lost', () => {
    const { storage } = setup({}, 1_000)

    expect(storage.backUp(KEY)).toBe(true)
  })

  it('makes room first: with five backups the oldest goes before the new one is written', () => {
    const initial: Record<string, string> = { [KEY]: RAW }
    for (let step = 1; step <= 5; step += 1) initial[KEYS.backup(step)] = `old ${String(step)}`
    const { web, storage } = setup(initial, 1_000)
    const order: string[] = []
    const removeItem = web.removeItem.bind(web)
    const setItem = web.setItem.bind(web)
    vi.spyOn(web, 'removeItem').mockImplementation((key) => {
      order.push(`remove ${key}`)
      removeItem(key)
    })
    vi.spyOn(web, 'setItem').mockImplementation((key, value) => {
      order.push(`set ${key}`)
      setItem(key, value)
    })

    storage.backUp(KEY)

    expect(order).toEqual([`remove ${KEYS.backup(1)}`, `set ${KEYS.backup(1_000)}`])
  })

  it('gives up at most one stored backup, to make room, when new ones cannot be written', () => {
    const initial: Record<string, string> = { [KEY]: RAW }
    for (let step = 1; step <= 5; step += 1) initial[KEYS.backup(step)] = `old ${String(step)}`
    const { web, storage } = setup(initial, 1_000)
    storage.backUp(KEY)
    web.failWrites(true)

    storage.backUp(KEY)
    storage.backUp(KEY)
    storage.backUp(KEY)

    expect(backupValues(web)).toHaveLength(4)
  })
})
