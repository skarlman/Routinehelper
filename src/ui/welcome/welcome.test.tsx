import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { defaultPersonData } from '@/domain/defaults'
import { KEYS } from '@/ports/storage'
import { createMemoryStorage } from '@/ports/storage-fake'
import { at } from '@/test/builders'
import {
  nth,
  readPeople,
  readPersonData,
  readSettings,
  replaceValue,
  restoreEnvironment,
  startApp,
  webKeys,
} from '@/test/render-app'

afterEach(restoreEnvironment)

function counter(prefix = 'id') {
  let count = 0
  return () => {
    count += 1
    return `${prefix}-${String(count)}`
  }
}

const MONDAY_MORNING = at('mon', '07:07')
const SATURDAY_NOON = at('sat', '12:00')

function startEmpty(now = MONDAY_MORNING, newId: () => string = counter()) {
  return startApp({ now, storage: createMemoryStorage(), newId })
}

const AVATAR_NAMES = [
  'Räv',
  'Björn',
  'Panda',
  'Koala',
  'Lejon',
  'Groda',
  'Bläckfisk',
  'Enhörning',
  'Sköldpadda',
  'Uggla',
  'Val',
  'Bi',
]

const nameField = () => screen.getByRole('textbox', { name: 'Vad heter du?' })
const avatarGroup = () => screen.getByRole('radiogroup', { name: 'Välj en bild' })

describe('the welcome screen (10)', () => {
  it('shows the heading "Välkommen! 🌿" on empty storage', () => {
    startEmpty()

    expect(screen.getByRole('heading', { name: 'Välkommen! 🌿' })).toBeInTheDocument()
  })

  it('offers a text field labelled "Vad heter du?"', () => {
    startEmpty()

    expect(nameField()).toBeInTheDocument()
  })

  it('offers a radio group "Välj en bild" with the 12 avatars', () => {
    startEmpty()

    const group = within(avatarGroup())
    const radios = group.getAllByRole('radio')
    AVATAR_NAMES.forEach((name, index) => {
      expect(group.getByRole('radio', { name })).toBe(nth(radios, index))
    })
    expect(radios).toHaveLength(12)
  })

  it('has the first avatar selected and no other', () => {
    startEmpty()

    const group = within(avatarGroup())
    expect(nth(group.getAllByRole('radio'), 0)).toBeChecked()
    expect(group.getAllByRole('radio', { checked: true })).toHaveLength(1)
  })

  it('offers a "Börja" button and no "Avbryt" on the very first start', () => {
    startEmpty()

    expect(screen.getByRole('button', { name: 'Börja' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Avbryt' })).not.toBeInTheDocument()
  })

  it('stores no person and no person data before "Börja" is pressed', () => {
    const { storage } = startEmpty()

    expect(webKeys(storage)).toEqual([])
  })

  it('is shown in akvarell', () => {
    startEmpty()

    expect(document.documentElement).toHaveAttribute('data-direction', 'akvarell')
  })

  it('is also shown when the stored settings have currentPersonId null', () => {
    const storage = createMemoryStorage({
      [KEYS.settings]: JSON.stringify({ schemaVersion: 1, currentPersonId: null, soundOn: true }),
    })

    startApp({ now: MONDAY_MORNING, storage, newId: counter() })

    expect(screen.getByRole('heading', { name: 'Välkommen! 🌿' })).toBeInTheDocument()
    expect(webKeys(storage).filter((key) => key.startsWith('rutin:v1:person:'))).toEqual([])
    expect(storage.web.getItem(KEYS.people)).toBeNull()
  })

  it('is shown in akvarell even when a stored preview state names another direction', () => {
    const storage = createMemoryStorage({
      [KEYS.preview]: JSON.stringify({ offsetMs: 0, direction: 'skog' }),
    })

    startApp({ now: MONDAY_MORNING, storage, newId: counter() })

    expect(document.documentElement).toHaveAttribute('data-direction', 'akvarell')
  })
})

describe('pressing "Börja" with a valid name (11)', () => {
  async function begin(name: string, avatarName?: string) {
    const newId = counter()
    const started = startEmpty(MONDAY_MORNING, newId)
    await replaceValue(started.user, nameField(), name)
    if (avatarName !== undefined) {
      await started.user.click(within(avatarGroup()).getByRole('radio', { name: avatarName }))
    }
    await started.user.click(screen.getByRole('button', { name: 'Börja' }))
    return started
  }

  it('stores the trimmed name', async () => {
    const { storage } = await begin('  Alex  ')

    expect(readPeople(storage).map((person) => person.name)).toEqual(['Alex'])
  })

  it('stores the id of the chosen avatar', async () => {
    const { storage } = await begin('Alex', 'Uggla')

    expect(readPeople(storage).map((person) => person.avatar)).toEqual(['owl'])
  })

  it('stores the first avatar when none was chosen', async () => {
    const { storage } = await begin('Alex')

    expect(readPeople(storage).map((person) => person.avatar)).toEqual(['fox'])
  })

  it('stores the akvarell theme', async () => {
    const { storage } = await begin('Alex')

    expect(readPeople(storage).map((person) => person.theme)).toEqual(['akvarell'])
  })

  it('makes the new person the current one', async () => {
    const { storage } = await begin('Alex')

    const person = nth(readPeople(storage), 0)
    expect(readSettings(storage)?.currentPersonId).toBe(person.id)
  })

  it('copies the default routines to the person', async () => {
    const { storage } = await begin('Alex')

    const stored = readPersonData(storage, nth(readPeople(storage), 0).id)
    const expected = defaultPersonData(counter('other'))
    expect(stored.morning.steps.map((step) => step.text)).toEqual(
      expected.morning.steps.map((step) => step.text),
    )
    expect(stored.evening.endTimes).toEqual(expected.evening.endTimes)
  })

  it('gives every copied step a fresh id from the id generator', async () => {
    const { storage } = await begin('Alex')

    const stored = readPersonData(storage, nth(readPeople(storage), 0).id)
    const ids = [stored.morning, stored.afternoon, stored.evening].flatMap((routine) =>
      routine.steps.map((step) => step.id),
    )
    expect(ids.length).toBeGreaterThan(0)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.every((id) => id.startsWith('id-'))).toBe(true)
    expect(ids).not.toContain(nth(readPeople(storage), 0).id)
  })

  it('shows the Nu view when a window is open', async () => {
    await begin('Alex')

    expect(screen.getByRole('region', { name: 'Nu' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Välkommen! 🌿' })).not.toBeInTheDocument()
  })

  it('shows the rest view when no window is open', async () => {
    const started = startEmpty(SATURDAY_NOON)
    await started.user.type(nameField(), 'Alex')

    await started.user.click(screen.getByRole('button', { name: 'Börja' }))

    expect(screen.getByText('Ingen rutin just nu 🌿')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Hej, Alex 🌿' })).toBeInTheDocument()
  })

  it('keeps the person after a reload', async () => {
    const { reload } = await begin('Alex')

    reload()

    expect(screen.getByRole('region', { name: 'Nu' })).toBeInTheDocument()
    expect(screen.getByText('Alex', { exact: true })).toBeInTheDocument()
  })
})

describe('pressing "Börja" with an invalid name (12)', () => {
  const MESSAGE = 'Skriv 1–20 tecken'

  async function beginWith(name: string) {
    const started = startEmpty()
    await replaceValue(started.user, nameField(), name)
    await started.user.click(screen.getByRole('button', { name: 'Börja' }))
    return started
  }

  it.each([
    { label: 'empty', name: '' },
    { label: 'only spaces', name: '   ' },
    { label: '21 characters', name: 'a'.repeat(21) },
  ])('stores nothing for a name that is $label', async (c) => {
    const { storage } = await beginWith(c.name)

    expect(webKeys(storage)).toEqual([])
    expect(screen.getByRole('heading', { name: 'Välkommen! 🌿' })).toBeInTheDocument()
  })

  it('shows "Skriv 1–20 tecken" for an empty name', async () => {
    await beginWith('')

    expect(screen.getByText(MESSAGE)).toBeInTheDocument()
  })

  it('shows "Skriv 1–20 tecken" for a name of 21 characters', async () => {
    await beginWith('a'.repeat(21))

    expect(screen.getByText(MESSAGE)).toBeInTheDocument()
  })

  it('links the message to the field for assistive technology', async () => {
    await beginWith('')

    expect(nameField()).toHaveAccessibleDescription(MESSAGE)
  })

  it('moves focus to the field', async () => {
    await beginWith('')

    expect(nameField()).toHaveFocus()
  })

  it('accepts the name after it is corrected', async () => {
    const { user, storage } = await beginWith('')

    await user.type(nameField(), 'Alex')
    await user.click(screen.getByRole('button', { name: 'Börja' }))

    expect(readPeople(storage).map((person) => person.name)).toEqual(['Alex'])
  })

  it('has no message before "Börja" has been pressed', () => {
    startEmpty()

    expect(screen.queryByText(MESSAGE)).not.toBeInTheDocument()
    expect(nameField()).not.toHaveAccessibleDescription(MESSAGE)
  })
})
