import './zod-config.ts'
import { z } from 'zod'
import { parseHHMM } from './time.ts'

/** Data model from the product spec ("Data och kompatibilitet"). */
export const ROUTINE_KINDS = ['morning', 'afternoon', 'evening'] as const
export type RoutineKind = (typeof ROUTINE_KINDS)[number]
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6 // 0 = Monday
export const WEEKDAYS: readonly Weekday[] = [0, 1, 2, 3, 4, 5, 6]
export const TRANSPORTS = ['walk', 'drive'] as const
export type Transport = (typeof TRANSPORTS)[number]
/** Local time of day as "HH:MM", 00:00–23:59. */
export type HHMM = string
export type PersonId = string

/** The visual themes ("directions" in the styles); the value of `data-direction` on <html>. */
export const THEMES = ['akvarell', 'skog', 'skymning'] as const
export type Theme = (typeof THEMES)[number]

export interface Person {
  id: PersonId
  /** 1–20 characters, trimmed. */
  name: string
  /** An avatar id (see avatars.ts); unknown ids are shown as 🙂. */
  avatar: string
  theme: Theme
}

/** What can be changed about a person. */
export type PersonPatch = Partial<Pick<Person, 'name' | 'avatar' | 'theme'>>

export interface Settings {
  schemaVersion: 1
  currentPersonId: PersonId | null
  soundOn: boolean
}

export interface Step {
  id: string
  emoji: string
  text: string
  minutes: number
  days: boolean[]
  catalogId?: string | undefined
}

/** What the step sheet can change about a step. */
export type StepPatch = Partial<Pick<Step, 'emoji' | 'text' | 'minutes'>>

/** `Step.days` of a step that is active every weekday. A new array on every call. */
export function everyDay(): boolean[] {
  return WEEKDAYS.map(() => true)
}

export interface MorningDay {
  /** When the day starts. Used only to check that the steps fit before the leaving time. */
  wake: HHMM | null
  walk: HHMM | null
  drive: HHMM | null
  defaultTransport: Transport
}

export interface MorningRoutine {
  steps: Step[]
  days: MorningDay[]
}

export interface SimpleRoutine {
  steps: Step[]
  endTimes: (HHMM | null)[]
}

export interface PersonData {
  schemaVersion: 2
  morning: MorningRoutine
  afternoon: SimpleRoutine
  evening: SimpleRoutine
}

export interface Session {
  key: string
  checked: string[]
  chimed: string[]
  transportOverride?: Transport | undefined
  /** Temporary steps of this occurrence ("Bara idag"); their `days` are ignored. */
  extraSteps: Step[]
}

export const MAX_STEPS = 30
export const MAX_EXTRA_STEPS = 10
export const TEXT_MAX = 30
export const EMOJI_MAX_UNITS = 16
export const MINUTES_MIN = 1
export const MINUTES_MAX = 60
export const NAME_MAX = 20
export const MAX_PEOPLE = 10

/** Allowed end times per routine (inclusive). Keeps the windows from colliding. */
export const END_TIME_RANGE: Record<RoutineKind, { min: HHMM; max: HHMM }> = {
  morning: { min: '05:01', max: '12:59' },
  afternoon: { min: '13:01', max: '19:00' },
  evening: { min: '19:01', max: '23:59' },
}

/** Allowed wake-up times (inclusive): from when the morning window opens. */
export const WAKE_TIME_RANGE: { min: HHMM; max: HHMM } = { min: '05:00', max: '12:59' }

// Schemas: every value read from storage is parsed with these.
const hhmmSchema = z.string().refine((value) => parseHHMM(value) !== null)

/** "HH:MM" strings compare correctly as plain strings. */
function endTimeSchema(kind: RoutineKind) {
  const { min, max } = END_TIME_RANGE[kind]
  return hhmmSchema.refine((value) => value >= min && value <= max).nullable()
}

const stepSchema = z.object({
  id: z.string().min(1).max(64),
  emoji: z.string().min(1).max(EMOJI_MAX_UNITS),
  text: z.string().min(1).max(TEXT_MAX),
  minutes: z.number().int().min(MINUTES_MIN).max(MINUTES_MAX),
  days: z.array(z.boolean()).length(WEEKDAYS.length),
  catalogId: z.string().min(1).max(64).optional(),
})

const stepsSchema = z.array(stepSchema).max(MAX_STEPS)

const morningDaySchema = z.object({
  wake: hhmmSchema
    .refine((value) => value >= WAKE_TIME_RANGE.min && value <= WAKE_TIME_RANGE.max)
    .nullable(),
  walk: endTimeSchema('morning'),
  drive: endTimeSchema('morning'),
  defaultTransport: z.enum(TRANSPORTS),
})

function simpleRoutineSchema(kind: 'afternoon' | 'evening') {
  return z.object({
    steps: stepsSchema,
    endTimes: z.array(endTimeSchema(kind)).length(WEEKDAYS.length),
  })
}

export const personDataSchema: z.ZodType<PersonData> = z.object({
  schemaVersion: z.literal(2),
  morning: z.object({
    steps: stepsSchema,
    days: z.array(morningDaySchema).length(WEEKDAYS.length),
  }),
  afternoon: simpleRoutineSchema('afternoon'),
  evening: simpleRoutineSchema('evening'),
})

/** A person id is part of storage keys: letters, digits, "-" and "_" only (a UUID fits). */
const personIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/)

/** A name as it is stored: without text-direction control characters (they can reorder the
 * text around the name) and without surrounding spaces. */
export function cleanName(input: string): string {
  return input.replace(/[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '').trim()
}

export const peopleSchema: z.ZodType<Person[]> = z
  .array(
    z.object({
      id: personIdSchema,
      name: z
        .string()
        .min(1)
        .max(NAME_MAX)
        .refine((name) => cleanName(name) === name),
      avatar: z.string().min(1).max(32),
      theme: z.enum(THEMES),
    }),
  )
  .max(MAX_PEOPLE)
  // The id names the person's storage keys: two people must never share one.
  .refine((people) => new Set(people.map((person) => person.id)).size === people.length)

export const settingsSchema: z.ZodType<Settings> = z.object({
  schemaVersion: z.literal(1),
  currentPersonId: personIdSchema.nullable(),
  soundOn: z.boolean(),
})

/** A session stored before temporary steps existed has no `extraSteps`: it is read as none, so
 * that an update in the middle of a routine keeps the check-offs. */
export const sessionSchema: z.ZodType<Session> = z.object({
  key: z.string().min(1).max(40),
  checked: z.array(z.string().max(64)).max(MAX_STEPS + MAX_EXTRA_STEPS),
  chimed: z.array(z.string().max(64)).max(MAX_STEPS + MAX_EXTRA_STEPS + 1),
  transportOverride: z.enum(TRANSPORTS).optional(),
  extraSteps: z.array(stepSchema).max(MAX_EXTRA_STEPS).default([]),
})
