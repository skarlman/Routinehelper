import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { THEMES, type Person } from '@/domain/model'
import { KEYS } from '@/ports/storage'
import {
  aPerson,
  aPersonData,
  aSession,
  aStep,
  at,
  sessionKey,
  TEST_PERSON_ID,
  type SeedEntry,
} from '@/test/builders'
import {
  advance,
  follows,
  nth,
  readPeople,
  readSession,
  readSettings,
  replaceValue,
  restoreEnvironment,
  startApp,
  webKeys,
  type MemoryStorage,
  type StartOptions,
} from '@/test/render-app'

afterEach(restoreEnvironment)

const MONDAY_MORNING = at('mon', '07:07')
const ALEX_ID = TEST_PERSON_ID
const SAM_ID = 'person-2'
const NAME_MESSAGE = 'Skriv 1–20 tecken'

const alex = () => aPerson().withId(ALEX_ID).withName('Alex').withAvatar('fox').build()
const sam = () =>
  aPerson().withId(SAM_ID).withName('Sam').withAvatar('bear').withTheme('skog').build()

const alexData = () =>
  aPersonData()
    .withEndTime('morning', 'mon', '07:30')
    .withSteps('morning', [
      aStep().withId('a-1').withText('Packa väskan').build(),
      aStep().withId('a-2').withText('Borsta håret').build(),
    ])
    .build()

const samData = (end = '07:30') =>
  aPersonData()
    .withEndTime('morning', 'mon', end)
    .withSteps('morning', [
      aStep().withId('s-1').withText('Hitta skorna').build(),
      aStep().withId('s-2').withText('Ta jackan').build(),
    ])
    .build()

const monMorning = (checked: string[]) => aSession(sessionKey('mon', 'morning'), checked)

/** Alex (current, fox, akvarell) and Sam (bear, skog), each with their own steps. */
function twoPeople(overrides: { alex?: Partial<SeedEntry>; sam?: Partial<SeedEntry> } = {}) {
  return [
    { person: alex(), data: alexData(), ...overrides.alex },
    { person: sam(), data: samData(), ...overrides.sam },
  ]
}

async function startSettings(options: Partial<StartOptions> = {}) {
  const started = startApp({ now: MONDAY_MORNING, people: twoPeople(), ...options })
  await started.user.click(screen.getByRole('button', { name: 'Inställningar' }))
  return started
}

const nuCard = () => screen.getByRole('region', { name: 'Nu' })
const section = () => screen.getByRole('region', { name: 'Inställningar' })
const inSection = () => within(section())
const nameField = () => inSection().getByRole('textbox', { name: 'Namn' })
const avatarGroup = () => inSection().getByRole('radiogroup', { name: 'Välj en bild' })
const themeGroup = () => inSection().getByRole('radiogroup', { name: 'Tema' })

function row(name: string): HTMLElement {
  const found = inSection()
    .getAllByRole('listitem')
    .find((item) => item.textContent.includes(name))
  if (found === undefined) throw new Error(`No row for ${name}`)
  return found
}

const storedNames = (storage: MemoryStorage) => readPeople(storage).map((person) => person.name)
const storedOf = (storage: MemoryStorage, id: string): Person | undefined =>
  readPeople(storage).find((person) => person.id === id)

describe('the settings section on the editing screen (15)', () => {
  it.each(['Morgon', 'Eftermiddag', 'Kväll'])('is shown on the tab %s', async (tab) => {
    const { user } = await startSettings()

    await user.click(screen.getByRole('tab', { name: tab }))

    expect(section()).toBeInTheDocument()
  })

  it('has the headings "Du" and then "Byt person"', async () => {
    await startSettings()

    const you = inSection().getByRole('heading', { name: 'Du' })
    const switchPerson = inSection().getByRole('heading', { name: 'Byt person' })
    expect(follows(you, switchPerson)).toBe(true)
  })

  it('comes after the steps of the open routine', async () => {
    await startSettings()

    expect(follows(screen.getByRole('button', { name: /^Packa väskan/ }), section())).toBe(true)
  })
})

describe('"Du": the name (16)', () => {
  it('shows the stored name in a textbox labelled "Namn"', async () => {
    await startSettings()

    expect(nameField()).toHaveValue('Alex')
  })

  it('stores a valid change on every input', async () => {
    const { user, storage } = await startSettings()

    await user.type(nameField(), 'a')
    expect(storedNames(storage)).toEqual(['Alexa', 'Sam'])
    await user.type(nameField(), 'b')

    expect(storedNames(storage)).toEqual(['Alexab', 'Sam'])
  })

  it('stores the trimmed value', async () => {
    const { user, storage } = await startSettings()

    await replaceValue(user, nameField(), '  Robin  ')

    expect(storedNames(storage)).toEqual(['Robin', 'Sam'])
  })

  it('shows "Skriv 1–20 tecken" for an empty name and keeps the stored name', async () => {
    const { user, storage } = await startSettings()

    await replaceValue(user, nameField(), '')

    expect(inSection().getByText(NAME_MESSAGE)).toBeInTheDocument()
    expect(nameField()).toHaveAccessibleDescription(NAME_MESSAGE)
    expect(storedNames(storage)).toEqual(['Alex', 'Sam'])
  })

  it('shows "Skriv 1–20 tecken" for a name of 21 characters and keeps the stored name', async () => {
    const { user, storage } = await startSettings()

    await replaceValue(user, nameField(), 'a'.repeat(21))

    expect(inSection().getByText(NAME_MESSAGE)).toBeInTheDocument()
    expect(storedNames(storage)).toEqual(['Alex', 'Sam'])
  })

  it('reverts an invalid name to the stored one on blur', async () => {
    const { user } = await startSettings()
    await replaceValue(user, nameField(), '')

    await user.tab()

    expect(nameField()).toHaveValue('Alex')
    expect(inSection().queryByText(NAME_MESSAGE)).not.toBeInTheDocument()
  })

  it('shows the new name in the person list at once', async () => {
    const { user } = await startSettings()

    await replaceValue(user, nameField(), 'Alexis')

    expect(within(row('Alexis')).getByRole('button', { name: 'Alexis' })).toBeInTheDocument()
  })
})

describe('"Du": the avatar (16)', () => {
  it('has a radio group "Välj en bild" with the current avatar checked', async () => {
    await startSettings()

    expect(within(avatarGroup()).getAllByRole('radio')).toHaveLength(12)
    expect(within(avatarGroup()).getByRole('radio', { name: 'Räv' })).toBeChecked()
  })

  it('stores the id of the chosen avatar on the current person only', async () => {
    const { user, storage } = await startSettings()

    await user.click(within(avatarGroup()).getByRole('radio', { name: 'Uggla' }))

    expect(storedOf(storage, ALEX_ID)?.avatar).toBe('owl')
    expect(storedOf(storage, SAM_ID)?.avatar).toBe('bear')
    expect(within(avatarGroup()).getByRole('radio', { name: 'Uggla' })).toBeChecked()
  })
})

describe('"Du": the theme (16)', () => {
  it('has a radio group "Tema" with Akvarell, Skog and Skymning in that order', async () => {
    await startSettings()

    const radios = within(themeGroup()).getAllByRole('radio')
    expect(radios).toHaveLength(THEMES.length)
    for (const [index, name] of ['Akvarell', 'Skog', 'Skymning'].entries()) {
      expect(within(themeGroup()).getByRole('radio', { name })).toBe(nth(radios, index))
    }
  })

  it('has the stored theme checked', async () => {
    await startSettings({ currentPersonId: SAM_ID })

    expect(within(themeGroup()).getByRole('radio', { name: 'Skog' })).toBeChecked()
    expect(within(themeGroup()).getByRole('radio', { name: 'Akvarell' })).not.toBeChecked()
  })
})

describe('choosing a theme (17)', () => {
  it('sets data-direction on the html element at once', async () => {
    const { user } = await startSettings()

    await user.click(within(themeGroup()).getByRole('radio', { name: 'Skymning' }))

    expect(document.documentElement).toHaveAttribute('data-direction', 'skymning')
    expect(within(themeGroup()).getByRole('radio', { name: 'Skymning' })).toBeChecked()
  })

  it('stores the theme on the current person only', async () => {
    const { user, storage } = await startSettings()

    await user.click(within(themeGroup()).getByRole('radio', { name: 'Skymning' }))

    expect(storedOf(storage, ALEX_ID)?.theme).toBe('skymning')
    expect(storedOf(storage, SAM_ID)?.theme).toBe('skog')
  })

  it('applies the stored theme after a reload', async () => {
    const { user, reload } = await startSettings()
    await user.click(within(themeGroup()).getByRole('radio', { name: 'Skog' }))

    document.documentElement.removeAttribute('data-direction')
    reload()

    expect(document.documentElement).toHaveAttribute('data-direction', 'skog')
  })

  it('starts a person with the theme stored for them', () => {
    startApp({ now: MONDAY_MORNING, people: twoPeople(), currentPersonId: SAM_ID })

    expect(document.documentElement).toHaveAttribute('data-direction', 'skog')
  })
})

describe('"Byt person": the list (18)', () => {
  it('lists every person with their name', async () => {
    await startSettings()

    expect(inSection().getByRole('button', { name: 'Alex' })).toBeInTheDocument()
    expect(inSection().getByRole('button', { name: 'Sam' })).toBeInTheDocument()
  })

  it('shows the avatar of each person', async () => {
    await startSettings()

    expect(within(row('Alex')).getByText('🦊')).toBeInTheDocument()
    expect(within(row('Sam')).getByText('🐻')).toBeInTheDocument()
  })

  it('marks the current person with aria-current and nobody else', async () => {
    await startSettings()

    expect(inSection().getByRole('button', { name: 'Alex' })).toHaveAttribute(
      'aria-current',
      'true',
    )
    expect(inSection().getByRole('button', { name: 'Sam' })).not.toHaveAttribute('aria-current')
  })

  it('has "+ Ny person" after the people', async () => {
    await startSettings()

    const add = inSection().getByRole('button', { name: '+ Ny person' })
    expect(follows(inSection().getByRole('button', { name: 'Sam' }), add)).toBe(true)
  })
})

describe('switching person (18)', () => {
  const both = () =>
    twoPeople({
      alex: { session: monMorning(['a-1']) },
      sam: { session: monMorning(['s-1']) },
    })

  it("shows the other person's name and own steps in the Nu view", async () => {
    const { user } = await startSettings({ people: both() })

    await user.click(inSection().getByRole('button', { name: 'Sam' }))

    expect(screen.getByRole('region', { name: 'Nu' })).toHaveTextContent('Ta jackan')
    expect(screen.getByRole('checkbox', { name: 'Hitta skorna' })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Packa väskan' })).not.toBeInTheDocument()
    expect(screen.getByText('Sam', { exact: true })).toBeInTheDocument()
  })

  it("shows the other person's own check-offs", async () => {
    const { user } = await startSettings({ people: both() })

    await user.click(inSection().getByRole('button', { name: 'Sam' }))

    // The unchecked step is the current one: it is on the Nu card, not in the list.
    expect(screen.getByRole('checkbox', { name: 'Hitta skorna' })).toBeChecked()
    expect(within(nuCard()).getByText('Ta jackan')).toBeInTheDocument()
  })

  it("shows the first person's own check-offs again when switching back", async () => {
    const { user } = await startSettings({ people: both() })
    await user.click(inSection().getByRole('button', { name: 'Sam' }))
    await user.click(screen.getByRole('button', { name: 'Inställningar' }))

    await user.click(inSection().getByRole('button', { name: 'Alex' }))

    expect(screen.getByRole('checkbox', { name: 'Packa väskan' })).toBeChecked()
    expect(within(nuCard()).getByText('Borsta håret')).toBeInTheDocument()
  })

  it("applies the other person's theme", async () => {
    const { user } = await startSettings({ people: both() })
    expect(document.documentElement).toHaveAttribute('data-direction', 'akvarell')

    await user.click(inSection().getByRole('button', { name: 'Sam' }))

    expect(document.documentElement).toHaveAttribute('data-direction', 'skog')
  })

  it('stores the new current person in the settings', async () => {
    const { user, storage } = await startSettings({ people: both() })

    await user.click(inSection().getByRole('button', { name: 'Sam' }))

    expect(readSettings(storage)?.currentPersonId).toBe(SAM_ID)
  })

  it('shows the rest view of the other person when no window is open for them', async () => {
    const restingSam = { sam: { data: aPersonData().build() } }
    const { user } = await startSettings({ people: twoPeople(restingSam) })

    await user.click(inSection().getByRole('button', { name: 'Sam' }))

    // The rest view, greeting Sam; the wording by time of day is covered in rest-view.test.tsx.
    expect(screen.queryByRole('region', { name: 'Nu' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Sam')
  })

  it('keeps the check-offs of both people apart in storage', async () => {
    const { user, storage } = await startSettings({ people: both() })

    await user.click(inSection().getByRole('button', { name: 'Sam' }))
    // "Ta jackan" is Sam's current step: it is checked with the Nu card's one button.
    await user.click(within(nuCard()).getByRole('button'))

    expect(readSession(storage, ALEX_ID)?.checked).toEqual(['a-1'])
    expect(readSession(storage, SAM_ID)?.checked).toEqual(['s-1', 's-2'])
  })
})

describe('adding a person from the settings (19)', () => {
  const nameInWelcome = () => screen.getByRole('textbox', { name: 'Vad heter du?' })

  it('opens the welcome screen with "Börja" and an extra "Avbryt"', async () => {
    const { user } = await startSettings()

    await user.click(inSection().getByRole('button', { name: '+ Ny person' }))

    // Not the first-run greeting: the heading says where the user is.
    expect(screen.getByRole('heading', { level: 1, name: /Ny person/ })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /Välkommen/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Börja' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Avbryt' })).toBeInTheDocument()
  })

  it('returns to the settings with "Avbryt"', async () => {
    const { user } = await startSettings()
    await user.click(inSection().getByRole('button', { name: '+ Ny person' }))

    await user.click(screen.getByRole('button', { name: 'Avbryt' }))

    expect(screen.queryByRole('heading', { level: 1, name: /Ny person/ })).not.toBeInTheDocument()
    expect(section()).toBeInTheDocument()
  })

  it('stores nothing when "Avbryt" is pressed after a name was typed', async () => {
    const { user, storage } = await startSettings()
    const snapshot = () => webKeys(storage).map((key) => [key, storage.web.getItem(key)])
    const before = snapshot()
    await user.click(inSection().getByRole('button', { name: '+ Ny person' }))
    await user.type(nameInWelcome(), 'Robin')

    await user.click(screen.getByRole('button', { name: 'Avbryt' }))

    expect(snapshot()).toEqual(before)
  })

  it('stores the new person and makes them current when "Börja" is pressed', async () => {
    let count = 0
    const { user, storage } = await startSettings({
      newId: () => {
        count += 1
        return `new-${String(count)}`
      },
    })
    await user.click(inSection().getByRole('button', { name: '+ Ny person' }))
    await user.type(nameInWelcome(), '  Robin ')
    await user.click(
      within(screen.getByRole('radiogroup', { name: 'Välj en bild' })).getByRole('radio', {
        name: 'Val',
      }),
    )

    await user.click(screen.getByRole('button', { name: 'Börja' }))

    const added = readPeople(storage).find((person) => person.name === 'Robin')
    expect(readPeople(storage)).toHaveLength(3)
    expect(added).toMatchObject({ avatar: 'whale', theme: 'akvarell' })
    expect(readSettings(storage)?.currentPersonId).toBe(added?.id)
    expect(storage.web.getItem(KEYS.person(added?.id ?? ''))).not.toBeNull()
  })

  it('shows the new person in the Nu view and applies akvarell', async () => {
    const { user } = await startSettings({ currentPersonId: SAM_ID })
    expect(document.documentElement).toHaveAttribute('data-direction', 'skog')
    await user.click(inSection().getByRole('button', { name: '+ Ny person' }))
    await user.type(nameInWelcome(), 'Robin')

    await user.click(screen.getByRole('button', { name: 'Börja' }))

    expect(screen.getByRole('region', { name: 'Nu' })).toBeInTheDocument()
    expect(screen.getByText('Robin', { exact: true })).toBeInTheDocument()
    expect(document.documentElement).toHaveAttribute('data-direction', 'akvarell')
  })

  describe('at the limit', () => {
    const people = (count: number): SeedEntry[] =>
      Array.from({ length: count }, (_, index) => ({
        person: aPerson()
          .withId(`person-${String(index + 1)}`)
          .withName(`Person ${String(index + 1)}`)
          .build(),
        data: alexData(),
      }))

    it('disables "+ Ny person" and shows "Max 10 personer" at 10 people', async () => {
      await startSettings({ people: people(10) })

      expect(inSection().getByRole('button', { name: '+ Ny person' })).toBeDisabled()
      expect(inSection().getByText('Max 10 personer')).toBeInTheDocument()
    })

    it('keeps "+ Ny person" enabled and shows no limit text at 9 people', async () => {
      await startSettings({ people: people(9) })

      expect(inSection().getByRole('button', { name: '+ Ny person' })).toBeEnabled()
      expect(inSection().queryByText('Max 10 personer')).not.toBeInTheDocument()
    })
  })
})

describe('removing a person (20)', () => {
  const removeButton = (name: string) => within(row(name)).getByRole('button', { name: /Ta bort/ })
  const confirm = () => inSection().getByRole('button', { name: 'Ja, ta bort' })

  it('offers "Ta bort" on every row', async () => {
    await startSettings()

    expect(removeButton('Alex')).toBeInTheDocument()
    expect(removeButton('Sam')).toBeInTheDocument()
  })

  it('turns the row into a question with "Ja, ta bort" and "Avbryt"', async () => {
    const { user } = await startSettings()

    await user.click(removeButton('Sam'))

    expect(inSection().getByText('Ta bort Sam? Rutinerna försvinner.')).toBeInTheDocument()
    expect(confirm()).toBeInTheDocument()
    expect(inSection().getByRole('button', { name: 'Avbryt' })).toBeInTheDocument()
  })

  it('restores the row with "Avbryt" and removes nothing', async () => {
    const { user, storage } = await startSettings({
      people: twoPeople({ sam: { session: monMorning(['s-1']) } }),
    })
    await user.click(removeButton('Sam'))

    await user.click(inSection().getByRole('button', { name: 'Avbryt' }))

    expect(inSection().queryByText(/Rutinerna försvinner/)).not.toBeInTheDocument()
    expect(inSection().getByRole('button', { name: 'Sam' })).toBeInTheDocument()
    expect(removeButton('Sam')).toBeInTheDocument()
    expect(storedNames(storage)).toEqual(['Alex', 'Sam'])
    expect(storage.web.getItem(KEYS.person(SAM_ID))).not.toBeNull()
  })

  it('removes the person from the list with "Ja, ta bort"', async () => {
    const { user, storage } = await startSettings()
    await user.click(removeButton('Sam'))

    await user.click(confirm())

    expect(storedNames(storage)).toEqual(['Alex'])
    expect(inSection().queryByRole('button', { name: 'Sam' })).not.toBeInTheDocument()
  })

  it('removes the PersonData and the session of the removed person', async () => {
    const { user, storage } = await startSettings({
      people: twoPeople({ sam: { session: monMorning(['s-1']) } }),
    })
    expect(storage.web.getItem(KEYS.session(SAM_ID))).not.toBeNull()
    await user.click(removeButton('Sam'))

    await user.click(confirm())

    expect(storage.web.getItem(KEYS.person(SAM_ID))).toBeNull()
    expect(storage.web.getItem(KEYS.session(SAM_ID))).toBeNull()
  })

  it('keeps the data and the current person when another person is removed', async () => {
    const { user, storage } = await startSettings({
      people: twoPeople({ alex: { session: monMorning(['a-1']) } }),
    })
    await user.click(removeButton('Sam'))

    await user.click(confirm())

    expect(storage.web.getItem(KEYS.person(ALEX_ID))).not.toBeNull()
    expect(readSession(storage, ALEX_ID)?.checked).toEqual(['a-1'])
    expect(readSettings(storage)?.currentPersonId).toBe(ALEX_ID)
  })

  it('makes the first remaining person current when the current one is removed', async () => {
    const { user, storage } = await startSettings()
    await user.click(removeButton('Alex'))

    await user.click(confirm())

    expect(readSettings(storage)?.currentPersonId).toBe(SAM_ID)
    expect(storage.web.getItem(KEYS.person(ALEX_ID))).toBeNull()
  })

  it('shows the view of the new current person after removing the current one', async () => {
    const { user } = await startSettings()
    await user.click(removeButton('Alex'))

    await user.click(confirm())

    expect(screen.getByRole('region', { name: 'Nu' })).toHaveTextContent('Hitta skorna')
    expect(screen.getByText('Sam', { exact: true })).toBeInTheDocument()
    expect(document.documentElement).toHaveAttribute('data-direction', 'skog')
  })

  it('offers no "Ta bort" when only one person exists', async () => {
    await startSettings({ people: [{ person: alex(), data: alexData() }] })

    expect(inSection().queryByRole('button', { name: /Ta bort/ })).not.toBeInTheDocument()
  })

  it('offers no "Ta bort" any more once only one person is left', async () => {
    const { user } = await startSettings()
    await user.click(removeButton('Sam'))

    await user.click(confirm())

    expect(inSection().queryByRole('button', { name: /Ta bort/ })).not.toBeInTheDocument()
  })
})

describe("another person's stale session (21)", () => {
  const staleSession = () => aSession(sessionKey('sun', 'evening'), ['s-1'])

  it('removes it when the app starts', () => {
    const { storage } = startApp({
      now: MONDAY_MORNING,
      people: twoPeople({ sam: { session: staleSession() } }),
    })

    expect(readSession(storage, SAM_ID)).toBeNull()
  })

  it('keeps a session that still belongs to their open window when the app starts', () => {
    const session = monMorning(['s-1'])

    const { storage } = startApp({
      now: MONDAY_MORNING,
      people: twoPeople({ sam: { session } }),
    })

    expect(readSession(storage, SAM_ID)).toEqual(session)
  })

  it("leaves the current person's own valid session alone", () => {
    const session = monMorning(['a-1'])

    const { storage } = startApp({
      now: MONDAY_MORNING,
      people: twoPeople({ alex: { session }, sam: { session: staleSession() } }),
    })

    expect(readSession(storage, ALEX_ID)).toEqual(session)
  })

  describe('when the person is switched', () => {
    // Alex's window (end 07:30) closes at 08:30; Sam's (end 09:00) is open until 10:00. Time
    // passes while the editing screen is open, which does not drop sessions by itself.
    const WHILE_EDITING = 84 * 60_000
    const people = () =>
      twoPeople({
        alex: { session: monMorning(['a-1']) },
        sam: { session: monMorning(['s-1']), data: samData('09:00') },
      })

    it('removes the session of the person who was current and whose window has closed', async () => {
      const { user, storage } = await startSettings({ people: people() })
      advance(WHILE_EDITING)

      await user.click(inSection().getByRole('button', { name: 'Sam' }))

      expect(readSession(storage, ALEX_ID)).toBeNull()
    })

    it("keeps the new current person's session for their open window", async () => {
      const { user, storage } = await startSettings({ people: people() })
      advance(WHILE_EDITING)

      await user.click(inSection().getByRole('button', { name: 'Sam' }))

      expect(readSession(storage, SAM_ID)?.checked).toEqual(['s-1'])
      expect(screen.getByRole('checkbox', { name: 'Hitta skorna' })).toBeChecked()
    })
  })
})

describe('focus in the settings (review follow-up)', () => {
  const removeButton = (name: string) => within(row(name)).getByRole('button', { name: /Ta bort/ })
  const addButton = () => inSection().getByRole('button', { name: /Ny person/ })

  it('moves focus into the question when removal is asked for', async () => {
    const { user } = await startSettings()

    await user.click(removeButton('Sam'))

    expect(row('Sam')).toContainElement(document.activeElement as HTMLElement)
    expect(document.activeElement).not.toBe(document.body)
  })

  it('returns focus to the remove button of the row when the question is dismissed', async () => {
    const { user } = await startSettings()
    await user.click(removeButton('Sam'))

    await user.click(within(row('Sam')).getByRole('button', { name: 'Avbryt' }))

    expect(removeButton('Sam')).toHaveFocus()
  })

  it('moves focus to the add button after another person was removed', async () => {
    const { user } = await startSettings()
    await user.click(removeButton('Sam'))

    await user.click(within(row('Sam')).getByRole('button', { name: /Ja/ }))

    expect(addButton()).toHaveFocus()
  })

  it('returns focus to the add button when the new-person screen is cancelled', async () => {
    const { user } = await startSettings()
    await user.click(addButton())

    await user.click(screen.getByRole('button', { name: 'Avbryt' }))

    expect(addButton()).toHaveFocus()
  })

  it('moves focus to the heading of the new-person screen', async () => {
    const { user } = await startSettings()

    await user.click(addButton())

    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
  })
})

describe('pressing the current person in the list (review follow-up)', () => {
  it('stays in the settings', async () => {
    const { user } = await startSettings()

    await user.click(inSection().getByRole('button', { name: 'Alex' }))

    expect(section()).toBeInTheDocument()
  })
})
