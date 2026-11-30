import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { systemClock } from '@/ports/clock'
import { KEYS, type StoragePort } from '@/ports/storage'
import { createMemoryStorage } from '@/ports/storage-fake'
import {
  aPerson,
  aPersonData,
  aSession,
  at,
  seedApp,
  sessionKey,
  TEST_PERSON_ID,
} from '@/test/builders'
import {
  readSession,
  readSettings,
  restoreEnvironment,
  startApp,
  webKeys,
  type MemoryStorage,
} from '@/test/render-app'
import { App } from '@/ui/App'

afterEach(restoreEnvironment)

function counter(prefix = 'id') {
  let count = 0
  return () => {
    count += 1
    return `${prefix}-${String(count)}`
  }
}

describe('first start (10)', () => {
  it('shows the welcome screen on empty storage', () => {
    startApp({ now: at('mon', '07:07'), storage: createMemoryStorage(), newId: counter() })

    expect(screen.getByRole('heading', { name: 'Välkommen! 🌿' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Nu' })).not.toBeInTheDocument()
  })

  it('writes nothing to storage until "Börja" is pressed', () => {
    const { storage } = startApp({
      now: at('mon', '07:07'),
      storage: createMemoryStorage(),
      newId: counter(),
    })

    expect(webKeys(storage)).toEqual([])
  })

  it('shows the welcome screen on a people list from iteration 1 that has an unnamed person', () => {
    const dataJson = JSON.stringify(aPersonData().build())
    const storage = createMemoryStorage({
      [KEYS.settings]: JSON.stringify({
        schemaVersion: 1,
        currentPersonId: TEST_PERSON_ID,
        soundOn: true,
      }),
      [KEYS.people]: JSON.stringify([{ id: TEST_PERSON_ID, name: '', avatar: '🙂' }]),
      [KEYS.person(TEST_PERSON_ID)]: dataJson,
    })

    startApp({ now: at('mon', '07:07'), storage, newId: counter() })

    expect(screen.getByRole('heading', { name: 'Välkommen! 🌿' })).toBeInTheDocument()
    expect(storage.web.getItem(KEYS.person(TEST_PERSON_ID))).toBe(dataJson)
  })

  it('copies an unreadable people list to a backup key before anything else', () => {
    // The shape iteration 1 stored: no name and no theme, which the schema no longer accepts.
    const peopleJson = JSON.stringify([{ id: TEST_PERSON_ID, name: '', avatar: '🙂' }])
    const storage = createMemoryStorage({
      [KEYS.settings]: JSON.stringify({
        schemaVersion: 1,
        currentPersonId: TEST_PERSON_ID,
        soundOn: true,
      }),
      [KEYS.people]: peopleJson,
    })

    startApp({ now: at('mon', '07:07'), storage, newId: counter() })

    const backups = webKeys(storage).filter((key) => key.startsWith('rutin:backup:'))
    expect(backups).toHaveLength(1)
    expect(storage.web.getItem(backups[0] ?? '')).toBe(peopleJson)
  })

  it('backs up an unreadable people list and unreadable settings once, not on every start', () => {
    const storage = createMemoryStorage({
      [KEYS.settings]: 'not json',
      [KEYS.people]: JSON.stringify([{ id: TEST_PERSON_ID, name: '', avatar: '🙂' }]),
    })

    const { reload } = startApp({ now: at('mon', '07:07'), storage, newId: counter() })
    reload()

    const backups = webKeys(storage).filter((key) => key.startsWith('rutin:backup:'))
    expect(backups).toHaveLength(2)
  })

  it('opens the first person when the settings are unreadable but people exist', () => {
    const storage = createMemoryStorage({
      [KEYS.settings]: 'not json',
      [KEYS.people]: JSON.stringify([aPerson().withName('Alex').build()]),
      [KEYS.person(TEST_PERSON_ID)]: JSON.stringify(aPersonData().build()),
    })

    startApp({ now: at('mon', '07:07'), storage, newId: counter() })

    expect(screen.queryByRole('textbox', { name: 'Vad heter du?' })).not.toBeInTheDocument()
    expect(screen.getByText('Alex')).toBeInTheDocument()
    expect(storage.web.getItem(KEYS.settings)).toContain(TEST_PERSON_ID)
  })

  it('does not show the preview panel button in the plain app', () => {
    startApp({
      now: at('mon', '07:07'),
      data: aPersonData().withEndTime('morning', 'mon', '07:30').build(),
    })

    expect(
      screen.getByRole('heading', { level: 1, name: 'Morgon · Iväg 07:30' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Förhandsvisning' })).not.toBeInTheDocument()
  })
})

describe('choosing the current person at start', () => {
  it('opens the first person when the stored current person no longer exists', () => {
    const storage = createMemoryStorage()
    seedApp(storage, aPersonData().build())
    storage.write(KEYS.settings, { schemaVersion: 1, currentPersonId: 'gone', soundOn: true })

    startApp({ now: at('mon', '12:00'), storage })

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(aPerson().build().name)
    expect(readSettings(storage)?.currentPersonId).toBe(TEST_PERSON_ID)
  })
})

describe('session expiry (33)', () => {
  const data = () => aPersonData().withEndTime('morning', 'mon', '07:30').build()

  it('ignores and removes a stored session with another key', () => {
    const stale = aSession(sessionKey('sun', 'evening'), ['m1', 'm2'])

    const { storage } = startApp({ now: at('mon', '07:07'), data: data(), session: stale })

    expect(screen.getByRole('region', { name: 'Nu' })).toHaveTextContent('Klä på dig')
    expect(screen.getByRole('checkbox', { name: 'Ät frukost' })).not.toBeChecked()
    expect(readSession(storage)).toBeNull()
  })

  it('removes the stored session in the rest view', () => {
    const session = aSession(sessionKey('mon', 'morning'), ['m1'])

    const { storage } = startApp({ now: at('mon', '12:00'), data: data(), session })

    expect(screen.getByText('Ingen rutin just nu 🌿')).toBeInTheDocument()
    expect(readSession(storage)).toBeNull()
  })

  it('keeps a stored session whose key matches the active occurrence', () => {
    const session = aSession(sessionKey('mon', 'morning'), ['m1'])

    const { storage } = startApp({ now: at('mon', '07:07'), data: data(), session })

    expect(screen.getByRole('checkbox', { name: 'Klä på dig' })).toBeChecked()
    expect(readSession(storage)).toEqual(session)
  })

  it('keeps Monday evening check-offs at 00:15 on Tuesday', () => {
    const evening = aPersonData().withEndTime('evening', 'mon', '23:30').build()
    const session = aSession(sessionKey('mon', 'evening'), ['e1'])

    const { storage } = startApp({ now: at('tue', '00:15'), data: evening, session })

    expect(screen.getByRole('checkbox', { name: 'Pyjamas på' })).toBeChecked()
    expect(readSession(storage)).toEqual(session)
  })
})

describe('unreadable stored data (98)', () => {
  const settingsJson = JSON.stringify({
    schemaVersion: 1,
    currentPersonId: TEST_PERSON_ID,
    soundOn: true,
  })
  const peopleJson = JSON.stringify([aPerson().build()])

  function storageWithPersonData(raw: string): MemoryStorage {
    return createMemoryStorage({
      [KEYS.settings]: settingsJson,
      [KEYS.people]: peopleJson,
      [KEYS.person(TEST_PERSON_ID)]: raw,
    })
  }

  const broken = [
    { label: 'invalid JSON', raw: '{nope' },
    { label: 'JSON that fails validation', raw: '{"schemaVersion":1,"morning":"x"}' },
  ]

  it.each(broken)('starts normally with defaults when person data is $label', (c) => {
    startApp({ now: at('mon', '07:07'), storage: storageWithPersonData(c.raw), newId: counter() })

    expect(
      screen.getByRole('heading', { level: 1, name: 'Morgon · Iväg 08:00' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Nu' })).toBeInTheDocument()
  })

  it.each(broken)('copies person data that is $label to a backup key', (c) => {
    const { storage } = startApp({
      now: at('mon', '07:07'),
      storage: storageWithPersonData(c.raw),
      newId: counter(),
    })

    const backups = webKeys(storage).filter((key) => key.startsWith('rutin:backup:'))
    expect(backups).toHaveLength(1)
    expect(storage.web.getItem(backups[0] ?? '')).toBe(c.raw)
  })
})

describe('storage that cannot be written (103)', () => {
  const NOTICE = 'Det går inte att spara just nu. Dina ändringar finns kvar tills du stänger appen.'

  function failingStorage() {
    const storage = createMemoryStorage()
    // Seed through the real adapter first, then make every later write fail.
    seedApp(storage, aPersonData().withEndTime('morning', 'mon', '07:30').build())
    storage.web.failWrites(true)
    return storage
  }

  it('keeps check-off working in the UI', async () => {
    const { user } = startApp({ now: at('mon', '07:07'), storage: failingStorage() })

    await user.click(screen.getByRole('button', { name: 'Klart ✓' }))

    expect(screen.getByRole('checkbox', { name: 'Klä på dig' })).toBeChecked()
    expect(screen.getByRole('region', { name: 'Nu' })).toHaveTextContent('Ät frukost')
  })

  it('shows a calm notice with an OK button after a failed write', async () => {
    const { user } = startApp({ now: at('mon', '07:07'), storage: failingStorage() })

    await user.click(screen.getByRole('button', { name: 'Klart ✓' }))

    expect(
      screen.getAllByRole('status').some((region) => region.textContent.includes(NOTICE)),
    ).toBe(true)
    expect(screen.getByRole('button', { name: 'OK' })).toBeInTheDocument()
  })

  it('dismisses the notice with OK', async () => {
    const { user } = startApp({ now: at('mon', '07:07'), storage: failingStorage() })
    await user.click(screen.getByRole('button', { name: 'Klart ✓' }))

    await user.click(screen.getByRole('button', { name: 'OK' }))

    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument()
  })

  it('shows the notice only once per session', async () => {
    const { user } = startApp({ now: at('mon', '07:07'), storage: failingStorage() })
    await user.click(screen.getByRole('button', { name: 'Klart ✓' }))
    await user.click(screen.getByRole('button', { name: 'OK' }))

    // Uncheck the step in the list, then check it again from the Nu card: two more failed writes.
    await user.click(screen.getByRole('checkbox', { name: 'Klä på dig' }))
    await user.click(screen.getByRole('button', { name: 'Klart ✓' }))

    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument()
  })

  it('shows a single notice even when several writes fail before it is dismissed', async () => {
    const { user } = startApp({ now: at('mon', '07:07'), storage: failingStorage() })

    await user.click(screen.getByRole('button', { name: 'Klart ✓' }))
    await user.click(screen.getByRole('checkbox', { name: 'Klä på dig' }))

    expect(screen.getAllByText(NOTICE)).toHaveLength(1)
  })

  it('keeps the check-offs in memory over a reload', async () => {
    const { user, reload } = startApp({ now: at('mon', '07:07'), storage: failingStorage() })
    await user.click(screen.getByRole('button', { name: 'Klart ✓' }))

    reload()

    expect(screen.getByRole('checkbox', { name: 'Klä på dig' })).toBeChecked()
  })
})

describe('error boundary', () => {
  function throwingStorage(): StoragePort {
    return {
      read: () => {
        throw new Error('secret failure details')
      },
      readRaw: () => {
        throw new Error('secret failure details')
      },
      backUp: () => true,
      onExternalChange: () => () => undefined,
      write: () => undefined,
      remove: () => undefined,
      removeAll: () => undefined,
      onWriteFailure: () => () => undefined,
    }
  }

  function renderBroken() {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.useFakeTimers()
    vi.setSystemTime(at('mon', '07:07'))
    const sound = { unlock: () => Promise.resolve(), play: () => undefined }
    const wakeLock = { request: () => undefined, release: () => undefined }
    const files = {
      exportFile: () => Promise.resolve('downloaded' as const),
      readText: () => Promise.resolve(null),
    }
    render(
      <App
        storage={throwingStorage()}
        clock={systemClock}
        sound={sound}
        wakeLock={wakeLock}
        files={files}
      />,
    )
  }

  it('shows a calm message and a reload button when rendering throws', () => {
    renderBroken()

    expect(screen.getByText('Något gick snett')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ladda om' })).toBeInTheDocument()
  })

  it('shows no error message or stack trace', () => {
    renderBroken()

    expect(screen.getByText('Något gick snett')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('secret failure details')
    expect(document.body.textContent).not.toMatch(/\bat\s+\S+\s*\(|\.tsx?:\d+/)
  })
})

describe('shame-free copy (56)', () => {
  /** Whole words only, Unicode-aware: "senast" and "sensommar" do not count. */
  const SHAME_WORDS = /(?<![\p{L}\p{N}_])(?:missat|sen|försenad)(?![\p{L}\p{N}_])/iu

  function expectNoShameWords() {
    expect(SHAME_WORDS.test('Du är sen')).toBe(true)
    expect(SHAME_WORDS.test('Vi gör det senast fredag')).toBe(false)
    expect(document.body.textContent).not.toMatch(SHAME_WORDS)
  }

  const data = () =>
    aPersonData()
      .withEndTime('morning', 'mon', '07:30')
      .withEndTime('afternoon', 'mon', '17:00')
      .withEndTime('evening', 'mon', '20:30')
      .build()

  it('uses none in the Nu view', () => {
    startApp({ now: at('mon', '07:07'), data: data() })

    expect(screen.getByRole('region', { name: 'Nu' })).toBeInTheDocument()
    expectNoShameWords()
  })

  it.each([
    { label: 'morning', now: at('mon', '07:45') },
    { label: 'afternoon', now: at('mon', '17:30') },
    { label: 'evening', now: at('mon', '21:00') },
  ])('uses none in the $label time-up view', (c) => {
    startApp({ now: c.now, data: data() })

    expect(screen.getByRole('region', { name: 'Nu' })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /kvar/ })).not.toBeInTheDocument()
    expectNoShameWords()
  })

  it('uses none in the celebration', () => {
    const session = aSession(sessionKey('mon', 'morning'), ['m1', 'm2'])

    startApp({ now: at('mon', '07:45'), data: data(), session })

    expect(
      screen.getByRole('heading', { level: 2, name: 'Allt klart! Bra jobbat 🌟' }),
    ).toBeInTheDocument()
    expectNoShameWords()
  })

  it('uses none in the rest view', () => {
    startApp({ now: at('mon', '12:00'), data: data() })

    expect(screen.getByText('Ingen rutin just nu 🌿')).toBeInTheDocument()
    expectNoShameWords()
  })

  it('uses none in the editing screen, also with an open step and an invalid field', async () => {
    const { user } = startApp({ now: at('mon', '07:07'), data: data() })

    await user.click(screen.getByRole('button', { name: 'Inställningar' }))
    await user.click(screen.getByRole('button', { name: /^Klä på dig/ }))
    await user.clear(screen.getByRole('textbox', { name: 'Text' }))

    // The sheet is modal: the screen behind it is hidden from assistive technology.
    expect(screen.getByRole('tablist', { hidden: true })).toBeInTheDocument()
    expectNoShameWords()
  })
})
