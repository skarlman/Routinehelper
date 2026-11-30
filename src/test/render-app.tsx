import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { vi } from 'vitest'
import {
  peopleSchema,
  personDataSchema,
  sessionSchema,
  settingsSchema,
  type Person,
  type PersonData,
  type Session,
  type Settings,
} from '@/domain/model'
import type { Chime } from '@/domain/chimes'
import type { ExportOutcome, FilePort } from '@/ports/files'
import { systemClock } from '@/ports/clock'
import type { SoundPort } from '@/ports/sound'
import type { WakeLockPort } from '@/ports/wake-lock'
import { KEYS } from '@/ports/storage'
import { createMemoryStorage } from '@/ports/storage-fake'
import { createFakeHistory, type FakeHistory } from '@/ports/history-fake'
import { App } from '@/ui/App'
import { PreviewApp } from '@/ui/preview/PreviewApp'
import { aPersonData, seedApp, seedPeople, TEST_PERSON_ID, type SeedEntry } from './builders'

/** Shared helpers for the UI tests: render with fake timers, "reload", and inspect storage. */

export type MemoryStorage = ReturnType<typeof createMemoryStorage>

export interface StartOptions {
  /** The moment the (fake) system clock starts at. */
  now: Date
  /** Seeded person data. Default: aPersonData().build() (no end times). Ignored with `storage`. */
  data?: PersonData
  /** Seeded session. Ignored with `storage`. */
  session?: Session
  /** Several seeded people (each with data and optional session). Ignored with `storage`; takes
   * the place of `data` and `session`. */
  people?: SeedEntry[]
  /** Who is current when `people` is given. Default: the first person. */
  currentPersonId?: string
  /** A storage the caller prepared (empty, corrupt, failing ...). Nothing is seeded into it. */
  storage?: MemoryStorage
  newId?: () => string
  /** The stored `Settings.soundOn`. Default: true. Ignored with `storage`. */
  soundOn?: boolean
  /** The art files the app may show (the manifest). Default: none, so the emoji are shown. */
  art?: readonly string[]
}

/** A Sound port that records what was asked of it. */
export interface FakeSound extends SoundPort {
  /** Every chime that was played, in order. */
  played: Chime[]
  /** How many times `unlock` was called. */
  unlocks: number
  /** Every call in order: "unlock" or "play:<chime>". */
  log: string[]
}

/** A WakeLock port that remembers whether the lock is held. */
export interface FakeWakeLock extends WakeLockPort {
  held: boolean
  /** How many times the lock was requested. */
  requests: number
}

/** A File port that records exports and reads files like a browser would. */
export interface FakeFiles extends FilePort {
  /** Every file the user exported, in order. */
  exports: { name: string; text: string }[]
  /** What the next export reports. Default: 'downloaded'. */
  outcome: ExportOutcome
  /** Every file that was read, in order. */
  reads: File[]
}

function fakeFiles(): FakeFiles {
  const files: FakeFiles = {
    exports: [],
    outcome: 'downloaded',
    reads: [],
    exportFile: (name, text) => {
      files.exports.push({ name, text })
      return Promise.resolve(files.outcome)
    },
    readText: (file) => {
      files.reads.push(file)
      return file.text()
    },
  }
  return files
}

function fakeSound(): FakeSound {
  const sound: FakeSound = {
    played: [],
    unlocks: 0,
    log: [],
    unlock: () => {
      sound.unlocks += 1
      sound.log.push('unlock')
      return Promise.resolve()
    },
    play: (chime) => {
      sound.played.push(chime)
      sound.log.push(`play:${chime}`)
    },
  }
  return sound
}

function fakeWakeLock(): FakeWakeLock {
  const lock: FakeWakeLock = {
    held: false,
    requests: 0,
    request: () => {
      lock.held = true
      lock.requests += 1
    },
    release: () => {
      lock.held = false
    },
  }
  return lock
}

interface Ports {
  sound: FakeSound
  wakeLock: FakeWakeLock
  files: FakeFiles
  /** The browser history; `history.back()` is the system back button. */
  history: FakeHistory
}

export interface Started extends Ports {
  storage: MemoryStorage
  user: UserEvent
  /** Unmounts the app and renders a new one over the SAME storage, like a page reload. */
  reload: () => void
}

type MakeElement = (
  storage: MemoryStorage,
  newId: (() => string) | undefined,
  ports: Ports,
) => ReactElement

function start(options: StartOptions, makeElement: MakeElement): Started {
  vi.useFakeTimers()
  vi.setSystemTime(options.now)
  let storage = options.storage
  if (storage === undefined) {
    storage = createMemoryStorage()
    if (options.people) {
      const current = options.currentPersonId ?? options.people[0]?.person.id ?? null
      seedPeople(storage, options.people, current)
    } else {
      seedApp(storage, options.data ?? aPersonData().build(), options.session, options.soundOn)
    }
  }
  const ready = storage
  const ports: Ports = {
    sound: fakeSound(),
    wakeLock: fakeWakeLock(),
    files: fakeFiles(),
    history: createFakeHistory(),
  }
  let view = render(makeElement(ready, options.newId, ports))
  const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) })
  return {
    storage: ready,
    user,
    ...ports,
    reload: () => {
      view.unmount()
      view = render(makeElement(ready, options.newId, ports))
    },
  }
}

export function startApp(options: StartOptions): Started {
  return start(options, (storage, newId, ports) => {
    const idProps = newId ? { newId } : {}
    const artProps = options.art ? { art: options.art } : {}
    return <App storage={storage} clock={systemClock} {...ports} {...idProps} {...artProps} />
  })
}

export function startPreviewApp(options: StartOptions): Started {
  return start(options, (storage, newId, ports) => {
    const idProps = newId ? { newId } : {}
    return <PreviewApp storage={storage} baseClock={systemClock} {...ports} {...idProps} />
  })
}

/** Call from afterEach in every UI test file. */
export function restoreEnvironment(): void {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.documentElement.removeAttribute('data-direction')
}

/** Moves fake time forward (fires the app's timers) inside act. */
export function advance(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

/** Hides the page (the phone's screen turns off, or another app comes in front). */
export function hidePage(): void {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

/** Jumps the system clock and tells the app the tab became visible again. */
export function becomeVisibleAt(moment: Date): void {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  act(() => {
    vi.setSystemTime(moment)
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

/** jsdom has no matchMedia: stubs it so that only prefers-reduced-motion answers `reduce`. */
export function stubReducedMotion(reduce: boolean): void {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduce && query.includes('prefers-reduced-motion'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }))
}

/** Lets promises that are already resolved (a file read, an export) settle inside act. */
export async function settle(): Promise<void> {
  await act(async () => {
    for (let tick = 0; tick < 5; tick += 1) await Promise.resolve()
  })
}

/** The text of every polite live region (role="status") on the page. */
export function statusTexts(): string[] {
  return screen.queryAllByRole('status').map((region) => region.textContent)
}

/** Every key and raw value in the underlying Web Storage. */
export function snapshot(storage: MemoryStorage): Record<string, string> {
  return Object.fromEntries(webKeys(storage).map((key) => [key, storage.web.getItem(key) ?? '']))
}

export function backupKeys(storage: MemoryStorage): string[] {
  return webKeys(storage).filter((key) => key.startsWith('rutin:backup:'))
}

/** Replaces a field's content in one go (clear, then paste), so no intermediate value is saved. */
export async function replaceValue(user: UserEvent, field: HTMLElement, value: string) {
  await user.clear(field)
  if (value !== '') await user.paste(value)
}

/** user-event cannot type into type=time in jsdom reliably. */
export function changeTime(input: HTMLElement, value: string): void {
  fireEvent.change(input, { target: { value } })
}

export function nth<T>(items: readonly T[], index: number): T {
  const item = items[index]
  if (item === undefined) throw new Error(`No item at index ${String(index)}`)
  return item
}

/** True when `later` comes after `earlier` in document order. */
export function follows(earlier: Node, later: Node): boolean {
  return (earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
}

export function readPersonData(storage: MemoryStorage, personId = TEST_PERSON_ID): PersonData {
  const data = storage.read(KEYS.person(personId), personDataSchema)
  if (data === null) throw new Error('No person data stored')
  return data
}

export function readSession(storage: MemoryStorage, personId = TEST_PERSON_ID): Session | null {
  return storage.read(KEYS.session(personId), sessionSchema)
}

export function webKeys(storage: MemoryStorage): string[] {
  return Array.from({ length: storage.web.length }, (_, index) => storage.web.key(index)).filter(
    (key): key is string => key !== null,
  )
}

export function readPeople(storage: MemoryStorage): Person[] {
  return storage.read(KEYS.people, peopleSchema) ?? []
}

export function readSettings(storage: MemoryStorage): Settings | null {
  return storage.read(KEYS.settings, settingsSchema)
}
