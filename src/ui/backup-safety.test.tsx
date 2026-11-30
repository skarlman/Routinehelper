import { act, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BACKUP_TITLE,
  DATA_NOTICE_TEXT,
  IMPORT_CONFIRM_TEXT,
  IMPORT_CONFIRM_YES,
} from '@/domain/copy'
import { KEYS } from '@/ports/storage'
import { createMemoryStorage } from '@/ports/storage-fake'
import { aPerson, aPersonData, aStep, at, TEST_PERSON_ID } from '@/test/builders'
import {
  backupKeys,
  readPeople,
  readPersonData,
  restoreEnvironment,
  settle,
  startApp,
  statusTexts,
  type MemoryStorage,
} from '@/test/render-app'

afterEach(restoreEnvironment)

const NOW = at('mon', '07:07')
const settingsJson = (currentPersonId: string) =>
  JSON.stringify({ schemaVersion: 1, currentPersonId, soundOn: true })

/** The storage is too full for a backup: only writes to backup keys are rejected. */
function rejectBackups(storage: MemoryStorage): void {
  const setItem = storage.web.setItem.bind(storage.web)
  vi.spyOn(storage.web, 'setItem').mockImplementation((key, value) => {
    if (key.startsWith('rutin:backup:')) {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
    }
    setItem(key, value)
  })
}

describe('unreadable data whose backup cannot be stored stays where it is (98)', () => {
  it('leaves unreadable person data in the storage and still starts with defaults', () => {
    const storage = createMemoryStorage({
      [KEYS.settings]: settingsJson(TEST_PERSON_ID),
      [KEYS.people]: JSON.stringify([aPerson().build()]),
      [KEYS.person(TEST_PERSON_ID)]: '{nope',
    })
    rejectBackups(storage)

    startApp({ now: NOW, storage })

    expect(storage.web.getItem(KEYS.person(TEST_PERSON_ID))).toBe('{nope')
    expect(screen.getByRole('button', { name: 'Inställningar' })).toBeInTheDocument()
  })

  it('leaves an unreadable people list in the storage and shows the welcome screen', () => {
    const storage = createMemoryStorage({
      [KEYS.settings]: settingsJson('old-1'),
      [KEYS.people]: '[{"id":"old-1"}]',
    })
    rejectBackups(storage)

    startApp({ now: NOW, storage })

    expect(storage.web.getItem(KEYS.people)).toBe('[{"id":"old-1"}]')
    expect(screen.getByRole('textbox')).toBeInTheDocument()
  })
})

describe('an import whose backup cannot be stored (107)', () => {
  it('leaves the stored routines as they were and shows the imported ones', async () => {
    const data = aPersonData().build()
    const { user, storage } = startApp({ now: NOW, data })
    const before = storage.web.getItem(KEYS.person(TEST_PERSON_ID))
    await user.click(screen.getByRole('button', { name: 'Inställningar' }))
    const details = screen.getByText(BACKUP_TITLE).closest('details')
    if (details === null) throw new Error('no disclosure')
    await user.click(screen.getByText(BACKUP_TITLE))
    const input = details.querySelector('input[type="file"]')
    if (!(input instanceof HTMLInputElement)) throw new Error('no file input')
    const imported = aPersonData()
      .withSteps('morning', [aStep().withText('Hitta mössan').build()])
      .build()
    await user.upload(
      input,
      new File([JSON.stringify(imported)], 'rutiner.json', { type: 'application/json' }),
    )
    await settle()
    rejectBackups(storage)

    await user.click(within(details).getByRole('button', { name: IMPORT_CONFIRM_YES }))

    expect(storage.web.getItem(KEYS.person(TEST_PERSON_ID))).toBe(before)
    expect(screen.getByRole('button', { name: /^Hitta mössan/ })).toBeInTheDocument()
  })
})

describe('more unreadable values at start (98)', () => {
  const SAM_ID = 'person-sam'

  it('backs up settings and people from a newer version and leaves the routines untouched', () => {
    const peopleRaw = JSON.stringify([aPerson().build()])
    const settingsRaw = JSON.stringify({
      schemaVersion: 2,
      currentPersonId: TEST_PERSON_ID,
      soundOn: true,
    })
    const personRaw = '{ "left": "as it was" }'
    const storage = createMemoryStorage({
      [KEYS.settings]: settingsRaw,
      [KEYS.people]: peopleRaw,
      [KEYS.person(TEST_PERSON_ID)]: personRaw,
    })

    startApp({ now: NOW, storage })

    const backups = backupKeys(storage).map((key) => storage.web.getItem(key))
    expect(backups).toContain(settingsRaw)
    expect(backups).toContain(peopleRaw)
    expect(storage.web.getItem(KEYS.person(TEST_PERSON_ID))).toBe(personRaw)
    expect(screen.getByRole('textbox')).toBeInTheDocument()
    expect(statusTexts().some((text) => text.includes(DATA_NOTICE_TEXT))).toBe(true)
  })

  it('backs up and resets unreadable routines of a person who is not the current one', () => {
    const storage = createMemoryStorage({
      [KEYS.settings]: settingsJson(TEST_PERSON_ID),
      [KEYS.people]: JSON.stringify([
        aPerson().build(),
        aPerson().withId(SAM_ID).withName('Sam').build(),
      ]),
      [KEYS.person(TEST_PERSON_ID)]: JSON.stringify(aPersonData().build()),
      [KEYS.person(SAM_ID)]: '{nope',
    })

    startApp({ now: NOW, storage })

    expect(backupKeys(storage).map((key) => storage.web.getItem(key))).toEqual(['{nope'])
    expect(readPersonData(storage, SAM_ID).schemaVersion).toBe(2)
    expect(statusTexts().some((text) => text.includes(DATA_NOTICE_TEXT))).toBe(true)
  })
})

describe('another tab emptied the storage (100)', () => {
  it.each([
    ['removed the people list', KEYS.people],
    ['removed the settings and the people list', null],
  ])('shows the welcome screen and writes nothing when the other tab %s', (_name, key) => {
    const { storage } = startApp({ now: NOW, data: aPersonData().build() })
    if (key === null) storage.web.clear()
    const setItem = vi.spyOn(storage.web, 'setItem')
    const removeItem = vi.spyOn(storage.web, 'removeItem')

    act(() => {
      if (key === null) storage.externalChange(KEYS.session(TEST_PERSON_ID), null)
      else storage.externalChange(key, null)
    })

    expect(screen.getByRole('textbox')).toBeInTheDocument()
    expect(setItem).not.toHaveBeenCalled()
    expect(
      removeItem.mock.calls.every(([removed]) => removed === (key ?? KEYS.session(TEST_PERSON_ID))),
    ).toBe(true)
  })
})

describe('a person switch in another tab while the settings are open (100)', () => {
  const SAM_ID = 'person-sam'

  it('does not carry a half-typed name over to the other person', async () => {
    const { user, storage } = startApp({
      now: NOW,
      people: [
        { person: aPerson().build(), data: aPersonData().build() },
        { person: aPerson().withId(SAM_ID).withName('Sam').build(), data: aPersonData().build() },
      ],
    })
    await user.click(screen.getByRole('button', { name: 'Inställningar' }))
    await user.type(screen.getByRole('textbox', { name: 'Namn' }), 'x')

    act(() => {
      storage.externalChange(KEYS.settings, settingsJson(SAM_ID))
    })
    const field = screen.getByRole('textbox', { name: 'Namn' })
    expect(field).toHaveValue('Sam')
    await user.type(field, 'my')

    expect(readPeople(storage).map((person) => person.name)).toEqual(['Alexx', 'Sammy'])
  })
})

describe('an import that waits for its confirmation belongs to one person (107)', () => {
  const SAM_ID = 'person-sam'
  const people = () => [
    { person: aPerson().build(), data: aPersonData().build() },
    { person: aPerson().withId(SAM_ID).withName('Sam').build(), data: aPersonData().build() },
  ]

  it('drops the question when another tab switches to another person', async () => {
    const { user, storage } = startApp({ now: NOW, people: people() })
    const samBefore = storage.web.getItem(KEYS.person(SAM_ID))
    await user.click(screen.getByRole('button', { name: 'Inställningar' }))
    const details = screen.getByText(BACKUP_TITLE).closest('details')
    if (details === null) throw new Error('no disclosure')
    await user.click(screen.getByText(BACKUP_TITLE))
    const input = details.querySelector('input[type="file"]')
    if (!(input instanceof HTMLInputElement)) throw new Error('no file input')
    const file = new File([JSON.stringify(readPersonData(storage))], 'rutiner.json', {
      type: 'application/json',
    })
    await user.upload(input, file)
    await settle()
    expect(within(details).getByText(IMPORT_CONFIRM_TEXT)).toBeInTheDocument()

    act(() => {
      storage.externalChange(KEYS.settings, settingsJson(SAM_ID))
    })

    expect(screen.queryByText(IMPORT_CONFIRM_TEXT)).not.toBeInTheDocument()
    expect(storage.web.getItem(KEYS.person(SAM_ID))).toBe(samBefore)
  })
})
