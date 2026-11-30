import { screen, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { exportFileName, IMPORT_MAX_BYTES } from '@/domain/backup-file'
import {
  BACKUP_TITLE,
  EXPORT_LABEL,
  EXPORTED_TEXT,
  IMPORT_CONFIRM_NO,
  IMPORT_CONFIRM_TEXT,
  IMPORT_CONFIRM_YES,
  IMPORT_LABEL,
  IMPORT_NEWER_TEXT,
  IMPORT_TOO_LARGE_TEXT,
  IMPORT_UNREADABLE_TEXT,
  IMPORTED_TEXT,
} from '@/domain/copy'
import type { PersonData } from '@/domain/model'
import { KEYS } from '@/ports/storage'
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
  follows,
  readPeople,
  readPersonData,
  restoreEnvironment,
  settle,
  snapshot,
  startApp,
  statusTexts,
} from '@/test/render-app'

afterEach(restoreEnvironment)

const NOW = at('mon', '07:07')
const ALEX_ID = TEST_PERSON_ID
const SAM_ID = 'person-2'

const alexData = (): PersonData =>
  aPersonData()
    .withEndTime('morning', 'mon', '07:30')
    .withSteps('morning', [
      aStep().withId('a-1').withEmoji('🎒').withText('Packa väskan').build(),
      aStep().withId('a-2').withEmoji('🪮').withText('Borsta håret').build(),
    ])
    .build()

const samData = (): PersonData =>
  aPersonData()
    .withEndTime('morning', 'mon', '07:30')
    .withSteps('morning', [aStep().withId('s-1').withEmoji('👟').withText('Hitta skorna').build()])
    .build()

/** What a file from another phone could hold: other steps, catalog ids, end times, weekdays. */
const fileData = (): PersonData =>
  aPersonData()
    .withEndTime('morning', 'mon', '07:20')
    .withDrive('mon', '07:35')
    .withDefaultTransport('mon', 'drive')
    .withEndTime('afternoon', 'tue', '16:30')
    .withEndTime('evening', 'all', '20:15')
    .withSteps('morning', [
      aStep()
        .withId('f-1')
        .withEmoji('🧦')
        .withText('Strumpor')
        .withMinutes(4)
        .onDays('mon', 'tue')
        .build(),
      aStep()
        .withId('f-2')
        .withEmoji('🥣')
        .withText('Gröt')
        .withMinutes(12)
        .withCatalogId('breakfast')
        .build(),
      aStep().withId('f-3').withEmoji('🦷').withText('Tandborste').withMinutes(3).build(),
    ])
    .withSteps('evening', [
      aStep()
        .withId('f-4')
        .withEmoji('📖')
        .withText('Saga')
        .withMinutes(10)
        .withCatalogId('story')
        .build(),
    ])
    .build()

const people = () => [
  {
    person: aPerson().withId(ALEX_ID).withName('Alex').withAvatar('fox').build(),
    data: alexData(),
    session: aSession(sessionKey('mon', 'morning'), ['a-1']),
  },
  {
    person: aPerson().withId(SAM_ID).withName('Sam').withAvatar('bear').withTheme('skog').build(),
    data: samData(),
    session: aSession(sessionKey('mon', 'morning'), ['s-1']),
  },
]

const section = () => screen.getByRole('region', { name: 'Inställningar' })
const inSection = () => within(section())
const backupDetails = (): HTMLDetailsElement => {
  const details = inSection().getByText(BACKUP_TITLE).closest('details')
  if (details === null) throw new Error('The backup disclosure is not a <details>')
  return details
}
const inBackup = () => within(backupDetails())

function fileInput(): HTMLInputElement {
  const inputs = backupDetails().querySelectorAll('input[type="file"]')
  expect(inputs).toHaveLength(1)
  return inputs[0] as HTMLInputElement
}

async function openSettings(user: UserEvent) {
  await user.click(screen.getByRole('button', { name: 'Inställningar' }))
}

async function openBackup(user: UserEvent) {
  if (!backupDetails().open) {
    const summary = inSection().getByText(BACKUP_TITLE).closest('summary')
    if (summary === null) throw new Error('The disclosure has no <summary>')
    await user.click(summary)
  }
}

async function startBackup() {
  const started = startApp({ now: NOW, people: people() })
  await openSettings(started.user)
  await openBackup(started.user)
  return started
}

const jsonFile = (text: string, name = 'rutiner.json') =>
  new File([text], name, { type: 'application/json' })

async function upload(user: UserEvent, file: File) {
  await user.upload(fileInput(), file)
  await settle()
}

const idsOf = (data: PersonData) =>
  [...data.morning.steps, ...data.afternoon.steps, ...data.evening.steps].map((step) => step.id)

/** The routines with every step id removed, to compare routines of different people. */
function withoutIds(data: PersonData) {
  const strip = (steps: PersonData['morning']['steps']) =>
    steps.map((step) => Object.fromEntries(Object.entries(step).filter(([key]) => key !== 'id')))
  return {
    ...data,
    morning: { ...data.morning, steps: strip(data.morning.steps) },
    afternoon: { ...data.afternoon, steps: strip(data.afternoon.steps) },
    evening: { ...data.evening, steps: strip(data.evening.steps) },
  }
}

describe('"Säkerhetskopia" is a collapsed disclosure in the settings (104)', () => {
  it('is a details element with a summary that is collapsed at first', async () => {
    const { user } = startApp({ now: NOW, people: people() })
    await openSettings(user)

    const details = backupDetails()

    expect(details.querySelector('summary')).toHaveTextContent(BACKUP_TITLE)
    expect(details.open).toBe(false)
  })

  it('comes after "Byt person"', async () => {
    const { user } = startApp({ now: NOW, people: people() })
    await openSettings(user)

    const switchPerson = inSection().getByRole('heading', { name: 'Byt person' })

    expect(follows(switchPerson, backupDetails())).toBe(true)
  })

  it('shows Export and Import when opened', async () => {
    const { user } = startApp({ now: NOW, people: people() })
    await openSettings(user)

    await openBackup(user)

    expect(backupDetails().open).toBe(true)
    expect(inBackup().getByRole('button', { name: EXPORT_LABEL })).toBeVisible()
    expect(inBackup().getByText(IMPORT_LABEL)).toBeVisible()
  })
})

describe('"Exportera" (105)', () => {
  it('hands one file named after the local date to the file port', async () => {
    const { user, files } = await startBackup()

    await user.click(inBackup().getByRole('button', { name: EXPORT_LABEL }))

    expect(files.exports).toHaveLength(1)
    expect(files.exports[0]?.name).toBe(exportFileName(NOW))
  })

  it('exports exactly the stored routines of the current person', async () => {
    const { user, files, storage } = await startBackup()

    await user.click(inBackup().getByRole('button', { name: EXPORT_LABEL }))

    expect(JSON.parse(files.exports[0]?.text ?? '')).toEqual(readPersonData(storage, ALEX_ID))
  })

  it('leaves out name, avatar, theme, check-offs and everything else but the routines', async () => {
    const { user, files } = await startBackup()

    await user.click(inBackup().getByRole('button', { name: EXPORT_LABEL }))

    const text = files.exports[0]?.text ?? ''
    expect(Object.keys(JSON.parse(text) as object).sort()).toEqual([
      'afternoon',
      'evening',
      'morning',
      'schemaVersion',
    ])
    for (const leaked of ['Alex', 'fox', 'akvarell', 'checked', 'chimed', 'currentPersonId']) {
      expect(text).not.toContain(leaked)
    }
  })

  it('announces politely that the file was downloaded', async () => {
    const { user, files } = await startBackup()
    files.outcome = 'downloaded'

    await user.click(inBackup().getByRole('button', { name: EXPORT_LABEL }))
    await settle()

    expect(statusTexts().some((text) => text.includes(EXPORTED_TEXT))).toBe(true)
  })

  it.each(['shared', 'cancelled'] as const)(
    'announces nothing when the outcome is %s',
    async (outcome) => {
      const { user, files } = await startBackup()
      files.outcome = outcome

      await user.click(inBackup().getByRole('button', { name: EXPORT_LABEL }))
      await settle()

      expect(files.exports).toHaveLength(1)
      expect(statusTexts().some((text) => text.includes(EXPORTED_TEXT))).toBe(false)
    },
  )

  it('changes nothing in the storage', async () => {
    const { user, storage } = await startBackup()
    const before = snapshot(storage)

    await user.click(inBackup().getByRole('button', { name: EXPORT_LABEL }))
    await settle()

    expect(snapshot(storage)).toEqual(before)
  })
})

describe('"Importera": the picker and the checks (106)', () => {
  it('has exactly one file input that accepts JSON', async () => {
    await startBackup()

    expect(fileInput()).toHaveAttribute('accept', '.json,application/json')
  })

  it('opens the file picker when Importera is pressed', async () => {
    const { user } = await startBackup()
    let clicked = 0
    fileInput().addEventListener('click', () => {
      clicked += 1
    })

    await user.click(inBackup().getByText(IMPORT_LABEL))

    expect(clicked).toBeGreaterThan(0)
  })

  const rejected = [
    {
      label: 'a file larger than 100 kB',
      file: () => jsonFile('x'.repeat(IMPORT_MAX_BYTES + 1), 'big.json'),
      message: IMPORT_TOO_LARGE_TEXT,
    },
    {
      label: 'a file that is not JSON',
      file: () => jsonFile('{nope'),
      message: IMPORT_UNREADABLE_TEXT,
    },
    {
      label: 'JSON of the wrong shape',
      file: () => jsonFile(JSON.stringify({ schemaVersion: 1, morning: 'x' })),
      message: IMPORT_UNREADABLE_TEXT,
    },
    {
      label: 'a JSON list',
      file: () => jsonFile('[]'),
      message: IMPORT_UNREADABLE_TEXT,
    },
    {
      label: 'a file from a newer version (schemaVersion 3)',
      file: () => jsonFile(JSON.stringify({ ...fileData(), schemaVersion: 3 })),
      message: IMPORT_NEWER_TEXT,
    },
  ]

  it.each(rejected)('shows the message at the button for $label', async (c) => {
    const { user } = await startBackup()

    await upload(user, c.file())

    expect(inBackup().getByText(c.message)).toBeInTheDocument()
  })

  it.each(rejected)('changes nothing and writes no backup for $label', async (c) => {
    const { user, storage } = await startBackup()
    const before = snapshot(storage)

    await upload(user, c.file())

    expect(snapshot(storage)).toEqual(before)
    expect(backupKeys(storage)).toEqual([])
    expect(screen.queryByText(IMPORT_CONFIRM_TEXT)).not.toBeInTheDocument()
  })

  it('does not read a file that is too large', async () => {
    const { user, files } = await startBackup()

    await upload(user, jsonFile('x'.repeat(IMPORT_MAX_BYTES + 1), 'big.json'))

    expect(files.reads).toEqual([])
  })

  it('says "too large" and not "unreadable" for a large file that is also not JSON', async () => {
    const { user } = await startBackup()

    await upload(user, jsonFile('x'.repeat(IMPORT_MAX_BYTES + 1), 'big.json'))

    expect(inBackup().queryByText(IMPORT_UNREADABLE_TEXT)).not.toBeInTheDocument()
  })

  it('accepts a file of exactly 100 kB for reading', async () => {
    const { user, files } = await startBackup()

    await upload(user, jsonFile('x'.repeat(IMPORT_MAX_BYTES), 'edge.json'))

    expect(files.reads).toHaveLength(1)
    expect(inBackup().queryByText(IMPORT_TOO_LARGE_TEXT)).not.toBeInTheDocument()
  })

  it('says "unreadable" when the file port cannot read the file', async () => {
    const { user, files } = await startBackup()
    files.readText = () => Promise.resolve(null)

    await upload(user, jsonFile(JSON.stringify(fileData())))

    expect(inBackup().getByText(IMPORT_UNREADABLE_TEXT)).toBeInTheDocument()
  })
})

describe('"Importera": confirming and replacing (107)', () => {
  const validFile = () => jsonFile(JSON.stringify(fileData()))

  it('asks first, with "Ja, byt ut" and "Avbryt", and changes nothing yet', async () => {
    const { user, storage } = await startBackup()
    const before = snapshot(storage)

    await upload(user, validFile())

    expect(inBackup().getByText(IMPORT_CONFIRM_TEXT)).toBeInTheDocument()
    expect(inBackup().getByRole('button', { name: IMPORT_CONFIRM_YES })).toBeInTheDocument()
    expect(inBackup().getByRole('button', { name: IMPORT_CONFIRM_NO })).toBeInTheDocument()
    expect(snapshot(storage)).toEqual(before)
  })

  it('changes nothing and removes the question on "Avbryt"', async () => {
    const { user, storage } = await startBackup()
    const before = snapshot(storage)
    await upload(user, validFile())

    await user.click(inBackup().getByRole('button', { name: IMPORT_CONFIRM_NO }))

    expect(screen.queryByText(IMPORT_CONFIRM_TEXT)).not.toBeInTheDocument()
    expect(snapshot(storage)).toEqual(before)
  })

  it('copies the previous routines to a backup key before replacing them', async () => {
    const { user, storage } = await startBackup()
    const previous = storage.web.getItem(KEYS.person(ALEX_ID))
    await upload(user, validFile())

    await user.click(inBackup().getByRole('button', { name: IMPORT_CONFIRM_YES }))

    const backups = backupKeys(storage)
    expect(backups).toHaveLength(1)
    expect(storage.web.getItem(backups[0] ?? '')).toBe(previous)
  })

  it("stores the file's routines with the same steps, order and end times", async () => {
    const { user, storage } = await startBackup()
    await upload(user, validFile())

    await user.click(inBackup().getByRole('button', { name: IMPORT_CONFIRM_YES }))

    expect(withoutIds(readPersonData(storage, ALEX_ID))).toEqual(withoutIds(fileData()))
  })

  it('gives every imported step an id that is not in the file and is used only once', async () => {
    const { user, storage } = await startBackup()
    await upload(user, validFile())

    await user.click(inBackup().getByRole('button', { name: IMPORT_CONFIRM_YES }))

    const stored = idsOf(readPersonData(storage, ALEX_ID))
    expect(stored).toHaveLength(idsOf(fileData()).length)
    expect(stored.filter((id) => idsOf(fileData()).includes(id))).toEqual([])
    expect(new Set(stored).size).toBe(stored.length)
  })

  it('drops unknown keys of the file when storing', async () => {
    const { user, storage } = await startBackup()
    await upload(user, jsonFile(JSON.stringify({ ...fileData(), name: 'Mallory', theme: 'skog' })))

    await user.click(inBackup().getByRole('button', { name: IMPORT_CONFIRM_YES }))

    expect(Object.keys(readPersonData(storage, ALEX_ID)).sort()).toEqual([
      'afternoon',
      'evening',
      'morning',
      'schemaVersion',
    ])
  })

  it("removes the current person's session", async () => {
    const { user, storage } = await startBackup()
    expect(storage.web.getItem(KEYS.session(ALEX_ID))).not.toBeNull()
    await upload(user, validFile())

    await user.click(inBackup().getByRole('button', { name: IMPORT_CONFIRM_YES }))

    expect(storage.web.getItem(KEYS.session(ALEX_ID))).toBeNull()
  })

  it('announces politely that the routines were imported', async () => {
    const { user } = await startBackup()
    await upload(user, validFile())

    await user.click(inBackup().getByRole('button', { name: IMPORT_CONFIRM_YES }))
    await settle()

    expect(statusTexts().some((text) => text.includes(IMPORTED_TEXT))).toBe(true)
    expect(screen.queryByText(IMPORT_CONFIRM_TEXT)).not.toBeInTheDocument()
  })

  it('leaves name, avatar and theme of everyone unchanged', async () => {
    const { user, storage } = await startBackup()
    const peopleBefore = storage.web.getItem(KEYS.people)
    const settingsBefore = storage.web.getItem(KEYS.settings)
    await upload(user, validFile())

    await user.click(inBackup().getByRole('button', { name: IMPORT_CONFIRM_YES }))

    expect(storage.web.getItem(KEYS.people)).toBe(peopleBefore)
    expect(storage.web.getItem(KEYS.settings)).toBe(settingsBefore)
    expect(readPeople(storage).map((person) => person.name)).toEqual(['Alex', 'Sam'])
  })

  it("leaves the other person's routines and session alone", async () => {
    const { user, storage } = await startBackup()
    const samRoutines = storage.web.getItem(KEYS.person(SAM_ID))
    const samSession = storage.web.getItem(KEYS.session(SAM_ID))
    await upload(user, validFile())

    await user.click(inBackup().getByRole('button', { name: IMPORT_CONFIRM_YES }))

    expect(storage.web.getItem(KEYS.person(SAM_ID))).toBe(samRoutines)
    expect(storage.web.getItem(KEYS.session(SAM_ID))).toBe(samSession)
  })

  it('shows the imported steps in the open routine list', async () => {
    const { user } = await startBackup()
    await upload(user, validFile())

    await user.click(inBackup().getByRole('button', { name: IMPORT_CONFIRM_YES }))

    expect(screen.getByRole('button', { name: /^Strumpor/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Packa väskan/ })).not.toBeInTheDocument()
  })

  it('keeps at most five backups', async () => {
    const { user, storage } = await startBackup()
    for (let step = 1; step <= 5; step += 1)
      storage.web.setItem(KEYS.backup(step), `old ${String(step)}`)
    await upload(user, validFile())

    await user.click(inBackup().getByRole('button', { name: IMPORT_CONFIRM_YES }))

    expect(backupKeys(storage)).toHaveLength(5)
    expect(storage.web.getItem(KEYS.backup(1))).toBeNull()
  })
})

describe('an export imported for another person (108)', () => {
  it('gives both people the same steps, order, emoji, text, minutes, weekdays and end times', async () => {
    const { user, files, storage } = await startBackup()
    await user.click(inBackup().getByRole('button', { name: EXPORT_LABEL }))
    const exported = files.exports[0]?.text ?? ''
    // Switch to Sam, who has other routines, and import Alex's file.
    await user.click(inSection().getByRole('button', { name: 'Sam' }))
    await openSettings(user)
    await openBackup(user)
    expect(withoutIds(readPersonData(storage, SAM_ID))).not.toEqual(
      withoutIds(readPersonData(storage, ALEX_ID)),
    )

    await upload(user, jsonFile(exported))
    await user.click(inBackup().getByRole('button', { name: IMPORT_CONFIRM_YES }))

    expect(withoutIds(readPersonData(storage, SAM_ID))).toEqual(
      withoutIds(readPersonData(storage, ALEX_ID)),
    )
  })

  it('keeps Sam as Sam: name, avatar and theme are not replaced by the file', async () => {
    const { user, files, storage } = await startBackup()
    await user.click(inBackup().getByRole('button', { name: EXPORT_LABEL }))
    const exported = files.exports[0]?.text ?? ''
    await user.click(inSection().getByRole('button', { name: 'Sam' }))
    await openSettings(user)
    await openBackup(user)

    await upload(user, jsonFile(exported))
    await user.click(inBackup().getByRole('button', { name: IMPORT_CONFIRM_YES }))

    expect(readPeople(storage).find((person) => person.id === SAM_ID)).toMatchObject({
      name: 'Sam',
      avatar: 'bear',
      theme: 'skog',
    })
  })
})
