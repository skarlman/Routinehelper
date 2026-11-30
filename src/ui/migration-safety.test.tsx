import { act, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { DATA_NOTICE_TEXT, RELOAD_LABEL, UPDATE_NEEDED_TEXT } from '@/domain/copy'
import type { PersonData } from '@/domain/model'
import { KEYS } from '@/ports/storage'
import { createMemoryStorage } from '@/ports/storage-fake'
import { aPerson, aPersonData, aSession, at, sessionKey, TEST_PERSON_ID } from '@/test/builders'
import {
  backupKeys,
  readPersonData,
  restoreEnvironment,
  startApp,
  statusTexts,
  type MemoryStorage,
} from '@/test/render-app'

afterEach(restoreEnvironment)

const NOW = at('mon', '07:07')
const SAM_ID = 'person-sam'
const settingsJson = JSON.stringify({
  schemaVersion: 1,
  currentPersonId: TEST_PERSON_ID,
  soundOn: true,
})

const current = () => aPersonData().withEndTime('morning', 'mon', '07:30').build()

/** The routines as the version before wake-up times stored them. */
function asVersion1(data: PersonData): unknown {
  return {
    ...data,
    schemaVersion: 1,
    morning: {
      ...data.morning,
      days: data.morning.days.map(({ walk, drive, defaultTransport }) => ({
        walk,
        drive,
        defaultTransport,
      })),
    },
  }
}

function storageWith(personRaw: string, more: Record<string, string> = {}): MemoryStorage {
  return createMemoryStorage({
    [KEYS.settings]: settingsJson,
    [KEYS.people]: JSON.stringify([aPerson().build()]),
    [KEYS.person(TEST_PERSON_ID)]: personRaw,
    ...more,
  })
}

const noticeShown = () => statusTexts().some((text) => text.includes(DATA_NOTICE_TEXT))
const personRaw = (storage: MemoryStorage, id = TEST_PERSON_ID) =>
  storage.web.getItem(KEYS.person(id))

describe('routines stored by the version before wake-up times (96)', () => {
  const v1Raw = JSON.stringify(asVersion1(current()))

  it('are kept and stored again as version 2 with the wake-up times filled in', () => {
    const storage = storageWith(v1Raw)

    startApp({ now: NOW, storage })

    const stored = readPersonData(storage)
    expect(stored.schemaVersion).toBe(2)
    expect(stored.morning.steps).toEqual(current().morning.steps)
    expect(stored.afternoon).toEqual(current().afternoon)
    expect(stored.evening).toEqual(current().evening)
    expect(stored.morning.days.map((day) => day.walk)).toEqual(
      current().morning.days.map((day) => day.walk),
    )
    expect(stored.morning.days.map((day) => day.wake)).toEqual([
      '06:50',
      '06:50',
      '06:50',
      '06:50',
      '06:50',
      '07:30',
      '07:30',
    ])
  })

  it('are shown, with no notice', () => {
    startApp({ now: NOW, storage: storageWith(v1Raw) })

    expect(screen.getByRole('region', { name: 'Nu' })).toHaveTextContent('Klä på dig')
    expect(noticeShown()).toBe(false)
  })

  // The migration only adds the wake-up times, so the old version needs no backup copy: one
  // per person would push real backups out of the five that are kept.
  it('are stored again without a backup copy', () => {
    const storage = storageWith(v1Raw)

    startApp({ now: NOW, storage })

    expect(backupKeys(storage)).toEqual([])
  })

  it('of six people leave the five backups that already exist where they are', () => {
    const people = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) =>
      aPerson().withId(`person-${id}`).withName(`Alex ${id}`).build(),
    )
    const initial: Record<string, string> = {
      [KEYS.settings]: JSON.stringify({
        schemaVersion: 1,
        currentPersonId: 'person-a',
        soundOn: true,
      }),
      [KEYS.people]: JSON.stringify(people),
    }
    for (const { id } of people) initial[KEYS.person(id)] = v1Raw
    for (let step = 1; step <= 5; step += 1) initial[KEYS.backup(step)] = `old ${String(step)}`
    const storage = createMemoryStorage(initial)

    startApp({ now: NOW, storage })

    expect(backupKeys(storage).map((key) => storage.web.getItem(key))).toEqual([
      'old 1',
      'old 2',
      'old 3',
      'old 4',
      'old 5',
    ])
    for (const { id } of people) expect(readPersonData(storage, id).schemaVersion).toBe(2)
  })

  it('do not push out the backup of unreadable routines made in the same start', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f']
    const people = ids.map((id) => aPerson().withId(`person-${id}`).withName(`Alex ${id}`).build())
    const initial: Record<string, string> = {
      [KEYS.settings]: JSON.stringify({
        schemaVersion: 1,
        currentPersonId: 'person-a',
        soundOn: true,
      }),
      [KEYS.people]: JSON.stringify(people),
    }
    for (const { id } of people) initial[KEYS.person(id)] = v1Raw
    initial[KEYS.person('person-a')] = '{nope'
    const storage = createMemoryStorage(initial)

    startApp({ now: NOW, storage })

    expect(backupKeys(storage).map((key) => storage.web.getItem(key))).toEqual(['{nope'])
  })

  it('do not cost another person their check-offs when the migrated routines cannot be stored', () => {
    const session = aSession(sessionKey('mon', 'morning'), ['m1'])
    const storage = createMemoryStorage({
      [KEYS.settings]: settingsJson,
      [KEYS.people]: JSON.stringify([
        aPerson().build(),
        aPerson().withId(SAM_ID).withName('Sam').build(),
      ]),
      [KEYS.person(TEST_PERSON_ID)]: JSON.stringify(current()),
      [KEYS.person(SAM_ID)]: v1Raw,
      [KEYS.session(SAM_ID)]: JSON.stringify(session),
    })
    storage.web.failWrites(true)

    startApp({ now: NOW, storage })

    expect(storage.web.getItem(KEYS.session(SAM_ID))).toBe(JSON.stringify(session))
  })
})

describe('version-2 routines without wake-up times are unreadable (96)', () => {
  const raw = JSON.stringify({ ...(asVersion1(current()) as object), schemaVersion: 2 })

  it('are backed up and replaced by the defaults, with the notice', () => {
    const storage = storageWith(raw)

    startApp({ now: NOW, storage })

    expect(backupKeys(storage).map((key) => storage.web.getItem(key))).toEqual([raw])
    expect(readPersonData(storage).schemaVersion).toBe(2)
    expect(noticeShown()).toBe(true)
  })
})

describe('routines from a newer version of the app stay untouched (102)', () => {
  const newerRaw = JSON.stringify({ ...current(), schemaVersion: 3, future: 'kept' })
  const sessionRaw = JSON.stringify({ key: 'from the newer version', future: true })
  const updateScreen = () => screen.queryByText(UPDATE_NEEDED_TEXT)

  it('are not replaced and not backed up at the start', () => {
    const storage = storageWith(newerRaw)

    startApp({ now: NOW, storage })

    expect(personRaw(storage)).toBe(newerRaw)
    expect(backupKeys(storage)).toEqual([])
  })

  it('show a calm screen that asks for a reload instead of the routines', () => {
    startApp({ now: NOW, storage: storageWith(newerRaw) })

    expect(updateScreen()).toBeInTheDocument()
    expect(screen.getByRole('button', { name: RELOAD_LABEL })).toBeInTheDocument()
    // Nothing to check off or edit: nothing this version shows could be saved.
    expect(screen.queryByRole('region', { name: 'Nu' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Inställningar' })).not.toBeInTheDocument()
    expect(noticeShown()).toBe(false)
  })

  it('keep the session that the newer version stored', () => {
    const storage = storageWith(newerRaw, { [KEYS.session(TEST_PERSON_ID)]: sessionRaw })

    const { reload } = startApp({ now: NOW, storage })
    reload()

    expect(storage.web.getItem(KEYS.session(TEST_PERSON_ID))).toBe(sessionRaw)
    expect(personRaw(storage)).toBe(newerRaw)
  })

  it('stored by another tab while this one is open bring up the same screen', () => {
    const storage = storageWith(JSON.stringify(current()))
    startApp({ now: NOW, storage })
    expect(updateScreen()).not.toBeInTheDocument()

    act(() => {
      storage.externalChange(KEYS.person(TEST_PERSON_ID), newerRaw)
    })

    expect(updateScreen()).toBeInTheDocument()
    expect(personRaw(storage)).toBe(newerRaw)
  })

  it('give the app back when another tab stores readable routines again', () => {
    const storage = storageWith(newerRaw)
    startApp({ now: NOW, storage })

    act(() => {
      storage.externalChange(KEYS.person(TEST_PERSON_ID), JSON.stringify(current()))
    })

    expect(updateScreen()).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Nu' })).toHaveTextContent('Klä på dig')
  })

  it('of another person are left alone, with their session', () => {
    const storage = storageWith(JSON.stringify(current()), {
      [KEYS.people]: JSON.stringify([
        aPerson().build(),
        aPerson().withId(SAM_ID).withName('Sam').build(),
      ]),
      [KEYS.person(SAM_ID)]: newerRaw,
      [KEYS.session(SAM_ID)]: JSON.stringify(aSession(sessionKey('sun', 'evening'), ['e1'])),
    })

    startApp({ now: NOW, storage })

    expect(personRaw(storage, SAM_ID)).toBe(newerRaw)
    expect(storage.web.getItem(KEYS.session(SAM_ID))).not.toBeNull()
    expect(backupKeys(storage)).toEqual([])
    expect(screen.getByRole('region', { name: 'Nu' })).toBeInTheDocument()
    expect(noticeShown()).toBe(false)
  })
})
