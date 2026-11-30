import { defaultPersonData } from '@/domain/defaults'
import { withFreshStepIds } from '@/domain/backup-file'
import { migrateApp, migratePersonData, type ChainResult } from '@/domain/migrations'
import {
  MAX_PEOPLE,
  sessionSchema,
  type Person,
  type PersonData,
  type PersonId,
  type PersonPatch,
  type RoutineKind,
  type Session,
  type Settings,
  type Step,
  type StepPatch,
  type Transport,
} from '@/domain/model'
import { canAddPerson, createPerson, removePerson, updatePerson } from '@/domain/people'
import { copyMonday, insertStep, removeStep, restoreTimes } from '@/domain/edit'
import {
  addExtraStep,
  pruneSession,
  removeExtraStep,
  restoreExtraStep,
  sessionFor,
  toggleChecked,
  updateExtraStep,
  withTransport,
} from '@/domain/session'
import { sessionIsStale, type Occurrence } from '@/domain/windows'
import { KEYS, type RawValue, type StoragePort } from '@/ports/storage'

/** The person using the app now, with their routines and stored session. */
export interface CurrentPerson {
  person: Person
  data: PersonData
  /** The stored session; may belong to an earlier occurrence until `dropStaleSession` runs. */
  session: Session | null
  /** True when their stored routines come from a newer version of the app. This version
   * then shows a screen that asks for a reload, holds the defaults in `data` only to have
   * something, and neither reads nor writes their routines and session. */
  newer: boolean
}

export interface AppState {
  /** Everyone on this phone, in the order they were added. */
  people: Person[]
  /** Null until the first person is created (welcome screen). */
  current: CurrentPerson | null
  /** `Settings.soundOn`: one switch for the whole phone. */
  soundOn: boolean
  /** True while the one-time "cannot save" notice should be visible. */
  storageNotice: boolean
  /** True while the notice about routines that could not be read should be visible. */
  dataNotice: boolean
}

export interface AppStore {
  getState: () => AppState
  subscribe: (listener: () => void) => () => void
  /** Stores a new person with a copy of the default routines and makes them current. `name`
   * is a validated name. Does nothing when the phone already holds the maximum. */
  addPerson: (name: string, avatar: string, now: Date) => void
  /** Changes the current person's name, avatar or theme. */
  updatePerson: (patch: PersonPatch) => void
  /** Makes another person current and loads their routines and session. */
  switchPerson: (id: PersonId, now: Date) => void
  /** Removes a person with their routines and session. The last person cannot be removed. */
  removePerson: (id: PersonId, now: Date) => void
  /** Replaces the current person's routines and stores them. */
  updateData: (update: (data: PersonData) => PersonData) => void
  /** Removes a step from a routine. Returns the undo, which puts the step back at its
   * position with its check-off; null when there was no such step. */
  removeStep: (kind: RoutineKind, stepId: string) => (() => void) | null
  /** Copies Monday's times of a routine to Tuesday–Friday. Returns the undo, which restores
   * the previous times for the same person only. */
  copyMonday: (kind: RoutineKind) => () => void
  /** Appends a temporary step ("Bara idag") to the open occurrence's session. */
  addExtraStep: (occurrence: Occurrence, step: Step, now: Date) => void
  updateExtraStep: (occurrence: Occurrence, stepId: string, patch: StepPatch) => void
  /** Removes a temporary step. Returns the undo, like `removeStep`. */
  removeExtraStep: (occurrence: Occurrence, stepId: string) => (() => void) | null
  /** Checks or unchecks a step of the open occurrence. */
  toggleStep: (occurrence: Occurrence, stepId: string) => void
  /** Switches today's transport for the open morning. */
  setTransport: (occurrence: Occurrence, transport: Transport) => void
  /** Stores which chimes the open occurrence has had (`chimed` is the whole list). */
  recordChimes: (occurrence: Occurrence, chimed: string[]) => void
  /** Removes a session that belongs to a window that has closed (no history is kept). */
  dropStaleSession: (now: Date) => void
  setSoundOn: (on: boolean) => void
  dismissStorageNotice: () => void
  dismissDataNotice: () => void
  /** Replaces the current person's routines with imported ones (validated by `parseImport`):
   * the routines they replace are backed up, the steps get fresh ids and the session goes. */
  importData: (data: PersonData) => void
}

function valueOf(raw: RawValue): unknown {
  return raw.state === 'ok' ? raw.value : undefined
}

/** What applies until settings are stored. */
const NO_SETTINGS: Settings = { schemaVersion: 1, currentPersonId: null, soundOn: true }

interface StoredApp {
  /** Null when no usable settings are stored. */
  settings: Settings | null
  people: Person[]
  /** True when a stored people list could not be used. */
  peopleLost: boolean
}

/** The first migration chain: the settings and the people list, which are versioned together
 * by the settings. A migrated result is stored. When something is unreadable, each of the two
 * that is usable on its own is kept; the rest is backed up and removed, so that it is not
 * backed up again on every start (it stays in place when the backup could not be stored).
 * Values from a newer version of the app are never interpreted. */
function readStoredApp(storage: StoragePort): StoredApp {
  const rawSettings = storage.readRaw(KEYS.settings)
  const rawPeople = storage.readRaw(KEYS.people)
  const app = migrateApp({ settings: valueOf(rawSettings), people: valueOf(rawPeople) })
  if (app.ok && rawSettings.state !== 'corrupt' && rawPeople.state !== 'corrupt') {
    const { settings, people } = app.value
    if (app.migrated) {
      if (settings !== null) storage.write(KEYS.settings, settings)
      storage.write(KEYS.people, people)
    }
    return { settings, people, peopleLost: false }
  }

  const newer = !app.ok && app.reason === 'newer'
  const settingsAlone = migrateApp({ settings: valueOf(rawSettings), people: undefined })
  const peopleAlone = migrateApp({ settings: undefined, people: valueOf(rawPeople) })
  const setAside = (key: string) => {
    if (storage.backUp(key)) storage.remove(key)
  }

  let settings: Settings | null = null
  if (!newer && rawSettings.state !== 'corrupt' && settingsAlone.ok) {
    settings = settingsAlone.value.settings
  } else {
    setAside(KEYS.settings)
  }
  if (!newer && rawPeople.state !== 'corrupt' && peopleAlone.ok) {
    return { settings, people: peopleAlone.value.people, peopleLost: false }
  }
  // The app continues with the welcome screen. The routines of the people in the unreadable
  // list stay where they are, untouched.
  setAside(KEYS.people)
  return { settings, people: [], peopleLost: rawPeople.state !== 'missing' }
}

/** Who is current at the start: the stored current person. A stored id that names nobody, or
 * missing or unreadable settings, falls back to the first person. Without a current person
 * the welcome screen is shown, unless the phone is already full. */
function startingPerson(settings: Settings | null, people: Person[]): Person | undefined {
  const currentId = settings?.currentPersonId ?? null
  const stored = people.find(({ id }) => id === currentId)
  if (stored !== undefined) return stored
  const fallsBack = settings === null || currentId !== null || people.length >= MAX_PEOPLE
  return fallsBack ? people[0] : undefined
}

/** Reads everything synchronously, so the first render already has the data. Without stored
 * settings or a current person nothing is written: the welcome screen creates the first person.
 * `now` is used to remove sessions of other people whose window has closed. */
export function createAppStore(storage: StoragePort, newId: () => string, now: Date): AppStore {
  let noticeShown = false
  const listeners = new Set<() => void>()
  // Set once everything is read; until then a write failure is remembered in `noticeShown`.
  let state: AppState | null = null

  // Subscribed before the first read: the backup of an unreadable value can already fail.
  storage.onWriteFailure(() => {
    if (noticeShown) return
    noticeShown = true
    if (state !== null) setState({ ...state, storageNotice: true })
  })

  // Both migration chains run here, before anything renders.
  const stored = readStoredApp(storage)
  let settings = stored.settings
  let dataNoticeNeeded = stored.peopleLost

  /** The person's stored routines after the migration chain; migrated routines are stored
   * (the migration only adds to them, so no backup copy is made: one per person would push
   * real backups out of the few that are kept). Unreadable routines are backed up and
   * replaced by the defaults, with a notice. Routines from a newer version stay untouched:
   * 'newer'. Null when nothing is stored. */
  function migrateStoredData(person: Person): PersonData | 'newer' | null {
    const personKey = KEYS.person(person.id)
    const raw = storage.readRaw(personKey)
    if (raw.state === 'missing') return null
    const result: ChainResult<PersonData> =
      raw.state === 'corrupt' ? { ok: false, reason: 'invalid' } : migratePersonData(raw.value)
    if (result.ok) {
      if (result.migrated) storage.write(personKey, result.value)
      return result.value
    }
    if (result.reason === 'newer') return 'newer'
    // Without a stored backup the unreadable original stays where it is: the defaults then
    // live in memory until the user changes something.
    const data = defaultPersonData(newId)
    if (storage.backUp(personKey)) storage.write(personKey, data)
    showDataNotice()
    return data
  }

  function showDataNotice(): void {
    dataNoticeNeeded = true
    if (state !== null && !state.dataNotice) setState({ ...state, dataNotice: true })
  }

  // The second chain: the routines of everyone on this phone.
  for (const person of stored.people) migrateStoredData(person)

  /** The person's routines (defaults when nothing is stored) and their session. */
  function load(person: Person): CurrentPerson {
    const personKey = KEYS.person(person.id)
    let data = migrateStoredData(person)
    if (data === 'newer') {
      return { person, data: defaultPersonData(newId), session: null, newer: true }
    }
    if (data === null) {
      data = defaultPersonData(newId)
      storage.write(personKey, data)
    }
    const sessionKey = KEYS.session(person.id)
    // Sessions are not migrated or backed up: an unreadable one holds nothing worth keeping.
    const session = storage.read(sessionKey, sessionSchema, { backup: false })
    if (session === null) storage.remove(sessionKey)
    return { person, data, session, newer: false }
  }

  function writeSettings(patch: Partial<Pick<Settings, 'currentPersonId' | 'soundOn'>>): void {
    settings = { ...(settings ?? NO_SETTINGS), ...patch }
    storage.write(KEYS.settings, settings)
  }

  /** Sessions of everyone but the current person that are stale for their own routines. */
  function sweepOtherSessions(people: Person[], currentId: PersonId | null, moment: Date): void {
    for (const person of people) {
      if (person.id === currentId) continue
      const sessionKey = KEYS.session(person.id)
      const session = storage.read(sessionKey, sessionSchema, { backup: false })
      if (session === null) continue
      // Through the chain: routines of an older version that could not be stored again yet
      // still say whether the session is stale.
      const raw = storage.readRaw(KEYS.person(person.id))
      const data = raw.state === 'ok' ? migratePersonData(raw.value) : null
      // A newer version's routines cannot judge its session here: both stay.
      if (data?.ok === false && data.reason === 'newer') continue
      if (data?.ok !== true || sessionIsStale(data.value, session, moment)) {
        storage.remove(sessionKey)
      }
    }
  }

  const first = startingPerson(settings, stored.people)
  if (first !== undefined && first.id !== settings?.currentPersonId) {
    writeSettings({ currentPersonId: first.id })
  }
  sweepOtherSessions(stored.people, first?.id ?? null, now)

  const loaded: AppState = {
    people: stored.people,
    current: first === undefined ? null : load(first),
    soundOn: (settings ?? NO_SETTINGS).soundOn,
    storageNotice: noticeShown,
    dataNotice: dataNoticeNeeded,
  }
  state = loaded
  const getState = (): AppState => state ?? loaded

  function setState(next: AppState): void {
    state = next
    for (const listener of listeners) listener()
  }

  function setCurrent(current: CurrentPerson): void {
    setState({ ...getState(), current })
  }

  /** Replaces the routines of `personId` while they are still the current person, and stores
   * them. Nothing happens when `update` returns the data it was given. */
  function changeData(personId: PersonId, update: (data: PersonData) => PersonData): void {
    const { current } = getState()
    if (current === null || current.newer || current.person.id !== personId) return
    const next = update(current.data)
    if (next === current.data) return
    setCurrent({ ...current, data: next })
    storage.write(KEYS.person(personId), next)
  }

  /** Stores the open occurrence's session after `change`, without check-offs and chimes of
   * steps that were removed meanwhile, so the lists cannot grow past what the schema accepts. */
  function updateSession(occurrence: Occurrence, change: (session: Session) => Session): void {
    const current = getState().current
    if (current === null || current.newer) return
    const changed = change(sessionFor(current.session, occurrence))
    const steps = [...current.data[occurrence.kind].steps, ...changed.extraSteps]
    const session = pruneSession(
      changed,
      steps.map((step) => step.id),
    )
    setCurrent({ ...current, session })
    storage.write(KEYS.session(current.person.id), session)
  }

  /** Makes `person` (already in `people`) current: stores it, loads their data, sweeps. */
  function makeCurrent(people: Person[], person: Person, moment: Date): void {
    writeSettings({ currentPersonId: person.id })
    setState({ ...getState(), people, current: load(person) })
    sweepOtherSessions(people, person.id, moment)
  }

  /** Another tab or the installed app changed the storage: read everything again and show it.
   * Read-only on purpose: writing here would make two instances answer each other forever.
   * A value that is unreadable at this moment keeps what this instance already has; the
   * instance that wrote it deals with it. A people list that is gone means the other instance
   * started over: this one follows to the welcome screen instead of writing old data back. */
  function reload(): void {
    const previous = getState()
    const rawSettings = storage.readRaw(KEYS.settings)
    const rawPeople = storage.readRaw(KEYS.people)
    if (rawSettings.state === 'corrupt' || rawPeople.state === 'corrupt') return
    const app = migrateApp({ settings: valueOf(rawSettings), people: valueOf(rawPeople) })
    if (!app.ok) return
    const people = app.value.people
    const find = (id: PersonId | null | undefined) => people.find((person) => person.id === id)
    const person =
      find(app.value.settings?.currentPersonId) ?? find(previous.current?.person.id) ?? people[0]

    let current: CurrentPerson | null = null
    if (person !== undefined) {
      const raw = storage.readRaw(KEYS.person(person.id))
      const stored = raw.state === 'ok' ? migratePersonData(raw.value) : null
      const kept = previous.current?.person.id === person.id ? previous.current.data : null
      if (stored?.ok === false && stored.reason === 'newer') {
        // The other instance runs a newer version: this one stops reading and writing their
        // routines and asks for a reload.
        current = { person, data: kept ?? defaultPersonData(newId), session: null, newer: true }
      } else {
        const data = stored?.ok === true ? stored.value : kept
        // Their routines are not there yet (the other instance is still writing): wait for
        // the next change.
        if (data === null) return
        const session = storage.read(KEYS.session(person.id), sessionSchema, { backup: false })
        current = { person, data, session, newer: false }
      }
    }
    settings = app.value.settings
    setState({ ...previous, people, current, soundOn: (settings ?? NO_SETTINGS).soundOn })
  }
  storage.onExternalChange(reload)

  return {
    getState,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    addPerson(name, avatar, moment) {
      const { people } = getState()
      if (!canAddPerson(people)) return
      const person = createPerson(newId(), name, avatar)
      const next = [...people, person]
      storage.write(KEYS.people, next)
      makeCurrent(next, person, moment)
    },
    updatePerson(patch) {
      const { people, current } = getState()
      if (current === null) return
      const next = updatePerson(people, current.person.id, patch)
      const person = next.find(({ id }) => id === current.person.id) ?? current.person
      setState({ ...getState(), people: next, current: { ...current, person } })
      storage.write(KEYS.people, next)
    },
    switchPerson(id, moment) {
      const { people, current } = getState()
      const person = people.find((candidate) => candidate.id === id)
      if (person === undefined || person.id === current?.person.id) return
      makeCurrent(people, person, moment)
    },
    removePerson(id, moment) {
      const { people, current } = getState()
      if (current === null) return
      const result = removePerson(people, current.person.id, id)
      if (result.people === people) return
      storage.write(KEYS.people, result.people)
      storage.remove(KEYS.person(id))
      storage.remove(KEYS.session(id))
      const next = result.people.find((person) => person.id === result.currentId)
      if (next !== undefined && next.id !== current.person.id) {
        makeCurrent(result.people, next, moment)
      } else {
        setState({ ...getState(), people: result.people })
      }
    },
    updateData(update) {
      const { current } = getState()
      if (current !== null) changeData(current.person.id, update)
    },
    removeStep(kind, stepId) {
      const { current } = getState()
      if (current === null) return null
      const personId = current.person.id
      const index = current.data[kind].steps.findIndex((step) => step.id === stepId)
      const step = current.data[kind].steps[index]
      if (step === undefined) return null
      // The check-off stays in the stored session until the session is written next; the
      // undo puts it back in case that happened in between.
      const session = current.session
      const wasChecked = session?.checked.includes(stepId) === true
      const wasChimed = session?.chimed.includes(stepId) === true
      changeData(personId, (data) => removeStep(data, kind, stepId))
      return () => {
        // `latest`: what is current when the undo is pressed, not when the step was removed.
        const latest = getState().current
        if (latest?.person.id !== personId || latest.newer) return
        // Already back (another tab, or a second call): never two steps with one id.
        if (latest.data[kind].steps.some(({ id }) => id === stepId)) return
        const data = insertStep(latest.data, kind, step, index)
        if (data === latest.data) return
        storage.write(KEYS.person(personId), data)
        const stored = latest.session
        if (stored === null || stored.key !== session?.key) {
          setCurrent({ ...latest, data })
          return
        }
        const add = (ids: string[], had: boolean) =>
          had && !ids.includes(stepId) ? [...ids, stepId] : ids
        const restored: Session = {
          ...stored,
          checked: add(stored.checked, wasChecked),
          chimed: add(stored.chimed, wasChimed),
        }
        setCurrent({ ...latest, data, session: restored })
        if (restored.checked !== stored.checked || restored.chimed !== stored.chimed) {
          storage.write(KEYS.session(personId), restored)
        }
      }
    },
    copyMonday(kind) {
      const before = getState().current
      if (before === null) return () => undefined
      const personId = before.person.id
      changeData(personId, (data) => copyMonday(data, kind))
      return () => {
        changeData(personId, (data) => restoreTimes(data, kind, before.data))
      }
    },
    addExtraStep(occurrence, step, moment) {
      updateSession(occurrence, (session) => addExtraStep(session, step, occurrence.end, moment))
    },
    updateExtraStep(occurrence, stepId, patch) {
      updateSession(occurrence, (session) => updateExtraStep(session, stepId, patch))
    },
    removeExtraStep(occurrence, stepId) {
      const { current } = getState()
      if (current === null) return null
      const personId = current.person.id
      const session = sessionFor(current.session, occurrence)
      const index = session.extraSteps.findIndex((step) => step.id === stepId)
      const step = session.extraSteps[index]
      if (step === undefined) return null
      const wasChecked = session.checked.includes(stepId)
      updateSession(occurrence, (stored) => removeExtraStep(stored, stepId))
      return () => {
        const latest = getState().current
        // Only while the same occurrence is still the stored one.
        if (latest?.person.id !== personId || latest.session?.key !== occurrence.sessionKey) return
        updateSession(occurrence, (stored) => restoreExtraStep(stored, step, index, wasChecked))
      }
    },
    toggleStep(occurrence, stepId) {
      updateSession(occurrence, (session) => toggleChecked(session, stepId))
    },
    setTransport(occurrence, transport) {
      updateSession(occurrence, (session) => withTransport(session, transport))
    },
    recordChimes(occurrence, chimed) {
      updateSession(occurrence, (session) => ({ ...session, chimed }))
    },
    dropStaleSession(moment) {
      const { current } = getState()
      if (current === null || current.newer) return
      if (!sessionIsStale(current.data, current.session, moment)) return
      setCurrent({ ...current, session: null })
      storage.remove(KEYS.session(current.person.id))
    },
    setSoundOn(on) {
      writeSettings({ soundOn: on })
      setState({ ...getState(), soundOn: on })
    },
    dismissStorageNotice() {
      setState({ ...getState(), storageNotice: false })
    },
    dismissDataNotice() {
      setState({ ...getState(), dataNotice: false })
    },
    importData(data) {
      const { current } = getState()
      if (current === null || current.newer) return
      const personKey = KEYS.person(current.person.id)
      const next = withFreshStepIds(data, newId)
      setCurrent({ ...current, data: next, session: null })
      // Without a stored backup the routines in the storage stay as they are; the imported
      // ones then live in memory until the user changes something.
      if (!storage.backUp(personKey)) return
      storage.write(personKey, next)
      storage.remove(KEYS.session(current.person.id))
    },
  }
}
