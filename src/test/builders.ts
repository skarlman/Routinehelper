import type {
  HHMM,
  MorningDay,
  Person,
  PersonData,
  RoutineKind,
  Session,
  Step,
  Theme,
  Transport,
  Weekday,
} from '@/domain/model'
import { KEYS, type StoragePort } from '@/ports/storage'

/** Test data builders. Invented data only: no real names, places or schedules. */

export type DayName = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'
const DAY_NAMES: DayName[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']

export function weekday(day: DayName): Weekday {
  return DAY_NAMES.indexOf(day) as Weekday
}

/** A local moment in the fixed test week Monday 2026-11-23 … Sunday 2026-11-29 (no DST change).
 * `at('tue', '00:15')` is Tuesday 2026-11-24 00:15. */
export function at(day: DayName, time: HHMM): Date {
  const [hours = 0, minutes = 0] = time.split(':').map(Number)
  return new Date(2026, 10, 23 + weekday(day), hours, minutes, 0, 0)
}

/** The session key of a routine that starts on `day` of the test week: "2026-11-23:morning". */
export function sessionKey(day: DayName, kind: RoutineKind): string {
  return `2026-11-${String(23 + weekday(day))}:${kind}`
}

let stepCounter = 0

/** `aStep().withText('Klä på dig').withMinutes(5).build()`. Ids are unique per test run unless
 * set with `withId`. */
export function aStep() {
  stepCounter += 1
  const step: Step = {
    id: `step-${String(stepCounter)}`,
    emoji: '⭐',
    text: `Steg ${String(stepCounter)}`,
    minutes: 5,
    days: [true, true, true, true, true, true, true],
  }
  const builder = {
    withId(id: string) {
      step.id = id
      return builder
    },
    withEmoji(emoji: string) {
      step.emoji = emoji
      return builder
    },
    withText(text: string) {
      step.text = text
      return builder
    },
    withMinutes(minutes: number) {
      step.minutes = minutes
      return builder
    },
    withCatalogId(catalogId: string) {
      step.catalogId = catalogId
      return builder
    },
    /** Active on these days only: `aStep().onDays('mon', 'tue')`. */
    onDays(...days: DayName[]) {
      step.days = DAY_NAMES.map((day) => days.includes(day))
      return builder
    },
    build(): Step {
      return { ...step, days: [...step.days] }
    },
  }
  return builder
}

/** `count` steps with ids "<prefix>-1" … and texts "<Prefix> 1" …, 5 minutes each. */
export function steps(count: number, prefix = 'steg'): Step[] {
  return Array.from({ length: count }, (_, index) =>
    aStep()
      .withId(`${prefix}-${String(index + 1)}`)
      .withText(`${prefix} ${String(index + 1)}`)
      .build(),
  )
}

const NO_TIMES: (HHMM | null)[] = [null, null, null, null, null, null, null]

/**
 * Starts with NO end times on any day and two steps per routine:
 * morning   "Klä på dig" (id m1, 👕, 5 min), "Ät frukost" (id m2, 🥣, 15 min)
 * afternoon "Ät mellanmål" (id a1, 🍎, 15 min), "Gör läxan" (id a2, 📚, 20 min)
 * evening   "Pyjamas på" (id e1, 🩳, 5 min), "Borsta tänderna" (id e2, 🪥, 3 min)
 *
 * `aPersonData().withEndTime('morning', 'mon', '07:30').build()`
 */
export function aPersonData() {
  const morningDays: MorningDay[] = NO_TIMES.map(() => ({
    wake: null,
    walk: null,
    drive: null,
    defaultTransport: 'walk' as const,
  }))
  const data: PersonData = {
    schemaVersion: 2,
    morning: {
      steps: [
        aStep().withId('m1').withEmoji('👕').withText('Klä på dig').withMinutes(5).build(),
        aStep().withId('m2').withEmoji('🥣').withText('Ät frukost').withMinutes(15).build(),
      ],
      days: morningDays,
    },
    afternoon: {
      steps: [
        aStep().withId('a1').withEmoji('🍎').withText('Ät mellanmål').withMinutes(15).build(),
        aStep().withId('a2').withEmoji('📚').withText('Gör läxan').withMinutes(20).build(),
      ],
      endTimes: [...NO_TIMES],
    },
    evening: {
      steps: [
        aStep().withId('e1').withEmoji('🩳').withText('Pyjamas på').withMinutes(5).build(),
        aStep().withId('e2').withEmoji('🪥').withText('Borsta tänderna').withMinutes(3).build(),
      ],
      endTimes: [...NO_TIMES],
    },
  }
  const builder = {
    /** Sets the end time (morning: the `walk` time) for one day, several days or every day. */
    withEndTime(kind: RoutineKind, days: DayName | DayName[] | 'all', time: HHMM | null) {
      const list = days === 'all' ? DAY_NAMES : Array.isArray(days) ? days : [days]
      for (const day of list) {
        const index = weekday(day)
        if (kind === 'morning') {
          const current = data.morning.days[index]
          if (current) current.walk = time
        } else {
          data[kind].endTimes[index] = time
        }
      }
      return builder
    },
    /** Sets the morning's wake-up time for one day, several days or every day. */
    withWake(days: DayName | DayName[] | 'all', time: HHMM | null) {
      const list = days === 'all' ? DAY_NAMES : Array.isArray(days) ? days : [days]
      for (const day of list) {
        const current = data.morning.days[weekday(day)]
        if (current) current.wake = time
      }
      return builder
    },
    /** Sets the morning's `drive` time for one day, several days or every day. */
    withDrive(days: DayName | DayName[] | 'all', time: HHMM | null) {
      const list = days === 'all' ? DAY_NAMES : Array.isArray(days) ? days : [days]
      for (const day of list) {
        const current = data.morning.days[weekday(day)]
        if (current) current.drive = time
      }
      return builder
    },
    withDefaultTransport(days: DayName | DayName[] | 'all', transport: Transport) {
      const list = days === 'all' ? DAY_NAMES : Array.isArray(days) ? days : [days]
      for (const day of list) {
        const current = data.morning.days[weekday(day)]
        if (current) current.defaultTransport = transport
      }
      return builder
    },
    withSteps(kind: RoutineKind, newSteps: Step[]) {
      data[kind].steps = newSteps
      return builder
    },
    build(): PersonData {
      return structuredClone(data)
    },
  }
  return builder
}

export function aSession(
  key: string,
  checked: string[] = [],
  rest: Partial<Pick<Session, 'chimed' | 'transportOverride' | 'extraSteps'>> = {},
): Session {
  return { key, checked, chimed: [], extraSteps: [], ...rest }
}

export const TEST_PERSON_ID = 'person-1'

/** `aPerson().withName('Sam').withTheme('skog').build()`. Defaults: Alex, fox, akvarell. */
export function aPerson() {
  const person: Person = { id: TEST_PERSON_ID, name: 'Alex', avatar: 'fox', theme: 'akvarell' }
  const builder = {
    withId(id: string) {
      person.id = id
      return builder
    },
    withName(name: string) {
      person.name = name
      return builder
    },
    withAvatar(avatar: string) {
      person.avatar = avatar
      return builder
    },
    withTheme(theme: Theme) {
      person.theme = theme
      return builder
    },
    build(): Person {
      return { ...person }
    },
  }
  return builder
}

export interface SeedEntry {
  person: Person
  data: PersonData
  session?: Session
}

/** Stores several people, each with their own data and optional session, and the settings. */
export function seedPeople(
  storage: StoragePort,
  entries: SeedEntry[],
  currentPersonId: string | null,
  soundOn = true,
): void {
  storage.write(KEYS.settings, { schemaVersion: 1, currentPersonId, soundOn })
  storage.write(
    KEYS.people,
    entries.map((entry) => entry.person),
  )
  for (const { person, data, session } of entries) {
    storage.write(KEYS.person(person.id), data)
    if (session) storage.write(KEYS.session(person.id), session)
  }
}

/** Stores a complete, valid app state (settings, Alex, their data and optionally a session) the
 * way the app itself would, so that a rendered app starts from it. */
export function seedApp(
  storage: StoragePort,
  data: PersonData,
  session?: Session,
  soundOn = true,
): void {
  const entry: SeedEntry = { person: aPerson().build(), data }
  if (session) entry.session = session
  seedPeople(storage, [entry], TEST_PERSON_ID, soundOn)
}
