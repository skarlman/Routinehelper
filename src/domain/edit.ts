import {
  EMOJI_MAX_UNITS,
  END_TIME_RANGE,
  everyDay,
  MAX_STEPS,
  MINUTES_MAX,
  MINUTES_MIN,
  TEXT_MAX,
  WAKE_TIME_RANGE,
  type HHMM,
  type MorningDay,
  type PersonData,
  type RoutineKind,
  type Step,
  type StepPatch,
  type Transport,
  type Weekday,
} from './model'
import { parseHHMM } from './time'

export type Validation<T> = { ok: true; value: T } | { ok: false; message: string }

const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

/** Exactly one emoji grapheme after trimming, at most 16 UTF-16 units. Message: "Välj en emoji". */
export function validateEmoji(input: string): Validation<string> {
  const value = input.trim()
  const count = [...graphemes.segment(value)].length
  if (count !== 1 || !EMOJI.test(value) || value.length > EMOJI_MAX_UNITS) {
    return { ok: false, message: 'Välj en emoji' }
  }
  return { ok: true, value }
}

/** What the emoji field should hold after `input` was typed over `previous`: a child picks a new
 * emoji without deleting the old one first, so the old one is dropped. */
export function replaceEmoji(previous: string, input: string): string {
  if (previous === '' || input === previous) return input
  const rest = input.startsWith(previous)
    ? input.slice(previous.length)
    : input.endsWith(previous)
      ? input.slice(0, -previous.length)
      : input
  // Nothing new was added (emptied field, or the same emoji again): leave it to the validation.
  return rest === '' || rest === previous ? input : rest
}

/** 1–30 characters after trimming (string length). Message: "Skriv 1–30 tecken". */
export function validateText(input: string): Validation<string> {
  const value = input.trim()
  if (value.length < 1 || value.length > TEXT_MAX) {
    return { ok: false, message: `Skriv 1–${String(TEXT_MAX)} tecken` }
  }
  return { ok: true, value }
}

/** A whole number 1–60. Message: "1–60 minuter". */
export function validateMinutes(input: string): Validation<number> {
  const value = /^\d+$/.test(input.trim()) ? Number(input.trim()) : Number.NaN
  if (!(value >= MINUTES_MIN && value <= MINUTES_MAX)) {
    return { ok: false, message: `${String(MINUTES_MIN)}–${String(MINUTES_MAX)} minuter` }
  }
  return { ok: true, value }
}

/** Empty (→ null) or "HH:MM" within END_TIME_RANGE[kind]. Message, e.g. for morning:
 * "Välj en tid mellan 05:01 och 12:59". */
export function validateEndTime(kind: RoutineKind, input: string): Validation<HHMM | null> {
  const value = input.trim()
  if (value === '') return { ok: true, value: null }
  const { min, max } = END_TIME_RANGE[kind]
  // Valid "HH:MM" strings compare correctly as plain strings.
  if (parseHHMM(value) === null || value < min || value > max) {
    return { ok: false, message: `Välj en tid mellan ${min} och ${max}` }
  }
  return { ok: true, value }
}

/** Empty (→ null) or "HH:MM" within WAKE_TIME_RANGE. */
export function validateWakeTime(input: string): Validation<HHMM | null> {
  const value = input.trim()
  if (value === '') return { ok: true, value: null }
  const { min, max } = WAKE_TIME_RANGE
  if (parseHHMM(value) === null || value < min || value > max) {
    return { ok: false, message: `Välj en tid mellan ${min} och ${max}` }
  }
  return { ok: true, value }
}

export function stepsOf(data: PersonData, kind: RoutineKind): Step[] {
  return data[kind].steps
}

function withSteps(data: PersonData, kind: RoutineKind, steps: Step[]): PersonData {
  return { ...data, [kind]: { ...data[kind], steps } }
}

/** The data with one step replaced by `change(step)`. */
function withStep(
  data: PersonData,
  kind: RoutineKind,
  stepId: string,
  change: (step: Step) => Step,
): PersonData {
  const steps = data[kind].steps.map((step) => (step.id === stepId ? change(step) : step))
  return withSteps(data, kind, steps)
}

/** The data with `step` last in the routine; unchanged data when the routine is full. */
function appendStep(data: PersonData, kind: RoutineKind, step: Step): PersonData {
  if (!canAddStep(data, kind)) return data
  return withSteps(data, kind, [...data[kind].steps, step])
}

/** False when the routine already holds MAX_STEPS steps. */
export function canAddStep(data: PersonData, kind: RoutineKind): boolean {
  return data[kind].steps.length < MAX_STEPS
}

/** "⭐ Nytt steg": what "Eget steg" starts from (5 min, all weekdays, no catalogId). */
export function newStep(id: string): Step {
  return { id, emoji: '⭐', text: 'Nytt steg', minutes: 5, days: everyDay() }
}

/** Appends "⭐ Nytt steg" (5 min, all weekdays, no catalogId) with the given id; unchanged data
 * when the routine is full. Never mutates its input. */
export function addStep(data: PersonData, kind: RoutineKind, id: string): PersonData {
  return appendStep(data, kind, newStep(id))
}

/** A suggestion from the catalog. */
export interface Suggestion {
  id: string
  emoji: string
  text: string
  minutes: number
  kind: RoutineKind
}

/** The suggestions to offer on a routine's tab: its own kind first, then the others, each in
 * catalog order. Suggestions with the same emoji and text appear once. */
export function suggestionsFor(catalog: Suggestion[], kind: RoutineKind): Suggestion[] {
  const ordered = [
    ...catalog.filter((entry) => entry.kind === kind),
    ...catalog.filter((entry) => entry.kind !== kind),
  ]
  const seen = new Set<string>()
  return ordered.filter((entry) => {
    const pair = `${entry.emoji}\n${entry.text}`
    if (seen.has(pair)) return false
    seen.add(pair)
    return true
  })
}

/** The step a suggestion becomes: a copy with its own id, active every weekday. */
export function stepFromSuggestion(id: string, suggestion: Suggestion): Step {
  return {
    id,
    emoji: suggestion.emoji,
    text: suggestion.text,
    minutes: suggestion.minutes,
    days: everyDay(),
    catalogId: suggestion.id,
  }
}

/** Appends a copy of a catalog suggestion; unchanged data when the routine is full. */
export function addCatalogStep(
  data: PersonData,
  kind: RoutineKind,
  id: string,
  suggestion: Suggestion,
): PersonData {
  return appendStep(data, kind, stepFromSuggestion(id, suggestion))
}

/** Moves the step at index `from` to index `to`. The same data when nothing moves. */
export function moveStep(
  data: PersonData,
  kind: RoutineKind,
  from: number,
  to: number,
): PersonData {
  const steps = data[kind].steps
  const step = steps[from]
  if (step === undefined || from === to || to < 0 || to >= steps.length) return data
  return withSteps(data, kind, steps.toSpliced(from, 1).toSpliced(to, 0, step))
}

/** Puts a step at `index` (at the end when the index is past it): the undo of a removal.
 * Unchanged data when the routine is full. */
export function insertStep(
  data: PersonData,
  kind: RoutineKind,
  step: Step,
  index: number,
): PersonData {
  if (!canAddStep(data, kind)) return data
  return withSteps(data, kind, data[kind].steps.toSpliced(Math.max(0, index), 0, step))
}

const TUESDAY_TO_FRIDAY = [1, 2, 3, 4]

/** Copies Monday's times to Tuesday–Friday. Morning: the wake-up time, both leaving times and
 * the default transport. */
export function copyMonday(data: PersonData, kind: RoutineKind): PersonData {
  if (kind === 'morning') {
    const monday = data.morning.days[0]
    if (monday === undefined) return data
    const days = data.morning.days.map((day, index) =>
      TUESDAY_TO_FRIDAY.includes(index) ? { ...monday } : day,
    )
    return { ...data, morning: { ...data.morning, days } }
  }
  const monday = data[kind].endTimes[0] ?? null
  const endTimes = data[kind].endTimes.map((time, index) =>
    TUESDAY_TO_FRIDAY.includes(index) ? monday : time,
  )
  return { ...data, [kind]: { ...data[kind], endTimes } }
}

/** The data with the Tuesday–Friday times of one routine as they are in `from`: the undo of
 * `copyMonday`. Other days keep what they hold now. */
export function restoreTimes(data: PersonData, kind: RoutineKind, from: PersonData): PersonData {
  const pick = <T>(now: T[], before: T[]): T[] =>
    now.map((value, index) =>
      TUESDAY_TO_FRIDAY.includes(index) ? (before[index] ?? value) : value,
    )
  if (kind === 'morning') {
    return {
      ...data,
      morning: { ...data.morning, days: pick(data.morning.days, from.morning.days) },
    }
  }
  return {
    ...data,
    [kind]: { ...data[kind], endTimes: pick(data[kind].endTimes, from[kind].endTimes) },
  }
}

export function updateStep(
  data: PersonData,
  kind: RoutineKind,
  stepId: string,
  patch: StepPatch,
): PersonData {
  return withStep(data, kind, stepId, (step) => ({ ...step, ...patch }))
}

export function removeStep(data: PersonData, kind: RoutineKind, stepId: string): PersonData {
  return withSteps(
    data,
    kind,
    data[kind].steps.filter((step) => step.id !== stepId),
  )
}

/** Sets or clears (null) the end time of one weekday. Morning writes `days[weekday].walk` and
 * leaves `drive` and `defaultTransport` untouched. */
export function setEndTime(
  data: PersonData,
  kind: RoutineKind,
  weekday: Weekday,
  value: HHMM | null,
): PersonData {
  if (kind === 'morning') return withMorningDay(data, weekday, { walk: value })
  const endTimes = data[kind].endTimes.map((time, index) => (index === weekday ? value : time))
  return { ...data, [kind]: { ...data[kind], endTimes } }
}

/** Turns one weekday of a step on or off. The last active weekday stays on:
 * "Välj minst en dag". Never mutates its input. */
export function toggleStepDay(
  data: PersonData,
  kind: RoutineKind,
  stepId: string,
  weekday: Weekday,
): Validation<PersonData> {
  const step = data[kind].steps.find((candidate) => candidate.id === stepId)
  if (step === undefined) return { ok: true, value: data }
  const days = step.days.map((active, index) => (index === weekday ? !active : active))
  if (!days.includes(true)) return { ok: false, message: 'Välj minst en dag' }
  return { ok: true, value: withStep(data, kind, stepId, (current) => ({ ...current, days })) }
}

function withMorningDay(
  data: PersonData,
  weekday: Weekday,
  patch: Partial<MorningDay>,
): PersonData {
  const days = data.morning.days.map((day, index) =>
    index === weekday ? { ...day, ...patch } : day,
  )
  return { ...data, morning: { ...data.morning, days } }
}

/** Sets or clears (null) the wake-up time of one weekday. */
export function setWakeTime(data: PersonData, weekday: Weekday, value: HHMM | null): PersonData {
  return withMorningDay(data, weekday, { wake: value })
}

/** Sets or clears (null) the morning's walking or ride time of one weekday. */
export function setMorningTime(
  data: PersonData,
  weekday: Weekday,
  transport: Transport,
  value: HHMM | null,
): PersonData {
  return withMorningDay(data, weekday, { [transport]: value })
}

/** Sets which transport applies by default on one weekday when both times are set. */
export function setDefaultTransport(
  data: PersonData,
  weekday: Weekday,
  transport: Transport,
): PersonData {
  return withMorningDay(data, weekday, { defaultTransport: transport })
}
