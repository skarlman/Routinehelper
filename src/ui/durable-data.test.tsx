import { act, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DATA_NOTICE_TEXT } from '@/domain/copy'
import { personDataSchema, type PersonData } from '@/domain/model'
import { KEYS } from '@/ports/storage'
import { createMemoryStorage } from '@/ports/storage-fake'
import {
  aPerson,
  aPersonData,
  aSession,
  aStep,
  at,
  sessionKey,
  TEST_PERSON_ID,
} from '@/test/builders'
import {
  backupKeys,
  readPersonData,
  restoreEnvironment,
  snapshot,
  startApp,
  statusTexts,
  type MemoryStorage,
} from '@/test/render-app'

afterEach(restoreEnvironment)

const MONDAY_MORNING = at('mon', '07:07')
const settingsJson = JSON.stringify({
  schemaVersion: 1,
  currentPersonId: TEST_PERSON_ID,
  soundOn: true,
})
const peopleJson = JSON.stringify([aPerson().build()])
/** Pretty-printed, so that a write that serializes the same data compactly is detectable. */
const pretty = (value: unknown) => JSON.stringify(value, null, 2)

const noticeShown = () => statusTexts().some((text) => text.includes(DATA_NOTICE_TEXT))
const nuCard = () => screen.getByRole('region', { name: 'Nu' })

function storageWith(entries: Record<string, string>): MemoryStorage {
  return createMemoryStorage({
    [KEYS.settings]: settingsJson,
    [KEYS.people]: peopleJson,
    ...entries,
  })
}

const personWith = (raw: string) => storageWith({ [KEYS.person(TEST_PERSON_ID)]: raw })

const validData = () => aPersonData().withEndTime('morning', 'mon', '07:30').build()

describe('unreadable person data: backup and one notice (98)', () => {
  const unreadable = [
    { label: 'corrupt JSON', raw: '{nope' },
    { label: 'valid JSON that fails validation', raw: '{"schemaVersion":1,"morning":"x"}' },
  ]

  it.each(unreadable)('copies person data that is $label to a backup key', (c) => {
    const storage = personWith(c.raw)

    startApp({ now: MONDAY_MORNING, storage })

    const backups = backupKeys(storage)
    expect(backups).toHaveLength(1)
    expect(storage.web.getItem(backups[0] ?? '')).toBe(c.raw)
  })

  it.each(unreadable)('stores defaults over person data that is $label', (c) => {
    const storage = personWith(c.raw)

    startApp({ now: MONDAY_MORNING, storage })

    expect(storage.web.getItem(KEYS.person(TEST_PERSON_ID))).not.toBe(c.raw)
    expect(personDataSchema.safeParse(readPersonData(storage)).success).toBe(true)
  })

  it.each(unreadable)('shows the notice with an OK button for person data that is $label', (c) => {
    startApp({ now: MONDAY_MORNING, storage: personWith(c.raw) })

    expect(noticeShown()).toBe(true)
    expect(screen.getByRole('button', { name: 'OK' })).toBeInTheDocument()
  })

  it('shows no notice when everything stored is valid', () => {
    startApp({ now: MONDAY_MORNING, data: validData() })

    expect(noticeShown()).toBe(false)
  })

  it('dismisses the notice with OK', async () => {
    const { user } = startApp({ now: MONDAY_MORNING, storage: personWith('{nope') })

    await user.click(screen.getByRole('button', { name: 'OK' }))

    expect(noticeShown()).toBe(false)
  })

  it('does not show the notice again after a reload, and writes no second backup', async () => {
    const storage = personWith('{nope')
    const { user, reload } = startApp({ now: MONDAY_MORNING, storage })
    await user.click(screen.getByRole('button', { name: 'OK' }))

    reload()

    expect(noticeShown()).toBe(false)
    expect(backupKeys(storage)).toHaveLength(1)
  })

  it('keeps at most five backups when another unreadable value is backed up', () => {
    const initial: Record<string, string> = {
      [KEYS.settings]: settingsJson,
      [KEYS.people]: peopleJson,
      [KEYS.person(TEST_PERSON_ID)]: '{nope',
    }
    for (let step = 1; step <= 5; step += 1) initial[KEYS.backup(step)] = `old ${String(step)}`
    const storage = createMemoryStorage(initial)

    startApp({ now: MONDAY_MORNING, storage })

    const backups = backupKeys(storage)
    expect(backups).toHaveLength(5)
    expect(storage.web.getItem(KEYS.backup(1))).toBeNull()
    expect(backups.map((key) => storage.web.getItem(key))).toContain('{nope')
  })
})

describe('an unreadable people list (98)', () => {
  // The shape iteration 1 stored: a person without a name or theme.
  const unreadablePeople = JSON.stringify([{ id: 'old-1', name: '', avatar: 'fox' }])
  const oldPersonRaw = '{ "left":   "exactly as it was" }'
  const oldSessionRaw = '{ "also": "untouched" }'

  function oldStorage() {
    return createMemoryStorage({
      [KEYS.settings]: JSON.stringify({
        schemaVersion: 1,
        currentPersonId: 'old-1',
        soundOn: true,
      }),
      [KEYS.people]: unreadablePeople,
      [KEYS.person('old-1')]: oldPersonRaw,
      [KEYS.session('old-1')]: oldSessionRaw,
    })
  }

  it('continues with the welcome screen', () => {
    startApp({ now: MONDAY_MORNING, storage: oldStorage() })

    expect(screen.getByRole('textbox')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Nu' })).not.toBeInTheDocument()
  })

  it('copies the people list to a backup key and shows the notice', () => {
    const storage = oldStorage()

    startApp({ now: MONDAY_MORNING, storage })

    expect(backupKeys(storage).map((key) => storage.web.getItem(key))).toContain(unreadablePeople)
    expect(noticeShown()).toBe(true)
  })

  it('leaves the stored data of the now unknown people byte for byte untouched', () => {
    const storage = oldStorage()

    startApp({ now: MONDAY_MORNING, storage })

    expect(storage.web.getItem(KEYS.person('old-1'))).toBe(oldPersonRaw)
    expect(storage.web.getItem(KEYS.session('old-1'))).toBe(oldSessionRaw)
  })
})

describe('unreadable settings and sessions (98)', () => {
  it('shows no notice when only the settings are unreadable', () => {
    const storage = createMemoryStorage({
      [KEYS.settings]: 'not json',
      [KEYS.people]: peopleJson,
      [KEYS.person(TEST_PERSON_ID)]: JSON.stringify(validData()),
    })

    startApp({ now: MONDAY_MORNING, storage })

    expect(noticeShown()).toBe(false)
    expect(nuCard()).toBeInTheDocument()
  })

  it.each([
    { label: 'corrupt JSON', raw: '{nope' },
    { label: 'valid JSON that fails validation', raw: '{"key":1}' },
  ])('removes a session that is $label without a backup and without a notice', (c) => {
    const storage = storageWith({
      [KEYS.person(TEST_PERSON_ID)]: JSON.stringify(validData()),
      [KEYS.session(TEST_PERSON_ID)]: c.raw,
    })

    startApp({ now: MONDAY_MORNING, storage })

    expect(storage.web.getItem(KEYS.session(TEST_PERSON_ID))).toBeNull()
    expect(backupKeys(storage)).toEqual([])
    expect(noticeShown()).toBe(false)
  })
})

describe('changes made by another tab (100)', () => {
  const seededSession = () => aSession(sessionKey('mon', 'morning'), [])
  const otherSteps = (): PersonData =>
    aPersonData()
      .withEndTime('morning', 'mon', '07:30')
      .withSteps('morning', [
        aStep().withId('x-1').withEmoji('🧢').withText('Hitta mössan').build(),
        aStep().withId('x-2').withEmoji('🧤').withText('Hitta vantarna').build(),
      ])
      .build()

  function start() {
    return startApp({ now: MONDAY_MORNING, data: validData(), session: seededSession() })
  }

  /** Another tab changes `key`; reports what this instance did to the storage in response. */
  function changeExternally(storage: MemoryStorage, key: string, raw: string | null) {
    const before = snapshot(storage)
    const setItem = vi.spyOn(storage.web, 'setItem')
    const removeItem = vi.spyOn(storage.web, 'removeItem')
    act(() => {
      storage.externalChange(key, raw)
    })
    const expected = { ...before }
    if (raw === null) Reflect.deleteProperty(expected, key)
    else expected[key] = raw
    return {
      after: snapshot(storage),
      expected,
      setItemKeys: setItem.mock.calls.map((call) => call[0]),
      removeItemKeys: removeItem.mock.calls.map((call) => call[0]),
    }
  }

  it('shows changed steps without a reload', () => {
    const { storage } = start()

    changeExternally(storage, KEYS.person(TEST_PERSON_ID), pretty(otherSteps()))

    expect(nuCard()).toHaveTextContent('Hitta mössan')
  })

  it('shows a changed name without a reload', () => {
    const { storage } = start()
    expect(screen.getByText('Alex')).toBeInTheDocument()

    changeExternally(storage, KEYS.people, pretty([aPerson().withName('Robin').build()]))

    expect(screen.getByText('Robin')).toBeInTheDocument()
    expect(screen.queryByText('Alex')).not.toBeInTheDocument()
  })

  it('shows a check-off made in the other tab without a reload', () => {
    const { storage } = start()
    // The current (unchecked) step is on the Nu card, not in the list.
    expect(screen.queryByRole('checkbox', { name: 'Klä på dig' })).not.toBeInTheDocument()

    changeExternally(
      storage,
      KEYS.session(TEST_PERSON_ID),
      pretty(aSession(sessionKey('mon', 'morning'), ['m1'])),
    )

    expect(screen.getByRole('checkbox', { name: 'Klä på dig' })).toBeChecked()
  })

  it('shows that a check-off was removed in the other tab (the session is gone)', () => {
    const { storage } = startApp({
      now: MONDAY_MORNING,
      data: validData(),
      session: aSession(sessionKey('mon', 'morning'), ['m1']),
    })
    expect(screen.getByRole('checkbox', { name: 'Klä på dig' })).toBeChecked()

    changeExternally(storage, KEYS.session(TEST_PERSON_ID), null)

    expect(screen.queryByRole('checkbox', { name: 'Klä på dig' })).not.toBeInTheDocument()
    expect(nuCard()).toHaveTextContent('Klä på dig')
  })

  it('shows the sound setting of the other tab in the open settings', async () => {
    const { user, storage } = start()
    await user.click(screen.getByRole('button', { name: 'Inställningar' }))
    expect(screen.getByRole('switch', { name: 'Ljud' })).toBeChecked()

    changeExternally(
      storage,
      KEYS.settings,
      pretty({ schemaVersion: 1, currentPersonId: TEST_PERSON_ID, soundOn: false }),
    )

    expect(screen.getByRole('switch', { name: 'Ljud' })).not.toBeChecked()
  })

  it.each([
    {
      label: 'steps',
      key: KEYS.person(TEST_PERSON_ID),
      raw: () => pretty(otherSteps()),
    },
    {
      label: 'the people list',
      key: KEYS.people,
      raw: () => pretty([aPerson().withName('Robin').build()]),
    },
    {
      label: 'the session',
      key: KEYS.session(TEST_PERSON_ID),
      raw: () => pretty(aSession(sessionKey('mon', 'morning'), ['m1'])),
    },
    {
      label: 'the settings',
      key: KEYS.settings,
      raw: () => pretty({ schemaVersion: 1, currentPersonId: TEST_PERSON_ID, soundOn: false }),
    },
    {
      label: 'an invalid person value',
      key: KEYS.person(TEST_PERSON_ID),
      raw: () => '{ "bad": 1 }',
    },
  ])('writes nothing in response to a change of $label', ({ key, raw }) => {
    const { storage } = start()

    const result = changeExternally(storage, key, raw())

    // Only the other tab's own value is in the storage, exactly as it set it: no re-serialized
    // copy, no cleanup, no backup, no removed key.
    expect(result.after).toEqual(result.expected)
    expect(result.setItemKeys.every((written) => written === key)).toBe(true)
    expect(result.removeItemKeys).toEqual([])
  })

  it('leaves the screen as it was after an invalid value from the other tab', () => {
    const { storage } = start()
    const before = nuCard().textContent

    changeExternally(storage, KEYS.person(TEST_PERSON_ID), '{ "bad": 1 }')

    expect(nuCard().textContent).toBe(before)
    expect(backupKeys(storage)).toEqual([])
  })

  it('ignores a backup written by the other tab', () => {
    const { storage } = start()
    const before = nuCard().textContent

    changeExternally(storage, KEYS.backup(1), 'raw')

    expect(nuCard().textContent).toBe(before)
  })
})

describe('a different catalog changes nothing in stored routines (101)', () => {
  // Steps whose emoji, text and catalogId exist in no catalog.
  const strangeData = () =>
    aPersonData()
      .withEndTime('morning', 'mon', '07:30')
      .withSteps('morning', [
        aStep()
          .withId('z-1')
          .withEmoji('🧩')
          .withText('Pussla ihop')
          .withCatalogId('no-such-catalog-entry')
          .build(),
        aStep().withId('z-2').withEmoji('🪁').withText('Flyga drake').build(),
      ])
      .build()
  const raw = pretty(strangeData())

  it('keeps the raw string under the person key identical and never writes that key', () => {
    const storage = personWith(raw)
    const setItem = vi.spyOn(storage.web, 'setItem')

    startApp({ now: MONDAY_MORNING, storage })

    expect(storage.web.getItem(KEYS.person(TEST_PERSON_ID))).toBe(raw)
    expect(setItem.mock.calls.map((call) => call[0])).not.toContain(KEYS.person(TEST_PERSON_ID))
  })

  it('shows the routines unchanged', () => {
    startApp({ now: MONDAY_MORNING, storage: personWith(raw) })

    expect(nuCard()).toHaveTextContent('Pussla ihop')
  })

  it('still writes nothing to the person key after a reload and with no backup made', () => {
    const storage = personWith(raw)
    const setItem = vi.spyOn(storage.web, 'setItem')
    const { reload } = startApp({ now: MONDAY_MORNING, storage })

    reload()

    expect(storage.web.getItem(KEYS.person(TEST_PERSON_ID))).toBe(raw)
    expect(setItem.mock.calls.map((call) => call[0])).not.toContain(KEYS.person(TEST_PERSON_ID))
    expect(backupKeys(storage)).toEqual([])
  })
})
