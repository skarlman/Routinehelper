import type { HHMM, PersonData, RoutineKind, Step, Transport, Weekday } from './model'
import { TRANSPORTS, WEEKDAYS } from './model'
import { parseHHMM } from './time'
import { WINDOW_START } from './windows'

/** Whether a routine's steps fit before one of its end times on a weekday. */
export interface Fit {
  /** Minutes of the steps active that weekday. */
  work: number
  /** End time minus work; null when that is before midnight. */
  latestStart: HHMM | null
  /** Morning: that day's wake-up time. Afternoon and evening: when the routine appears. */
  start: HHMM | null
  /** Minutes from start to end, never below 0; null without a start. */
  available: number | null
  /** True without a start, or when start + work is not past the end time. */
  fits: boolean
}

/** Minutes of the steps active on the weekday. */
export function workOn(steps: Step[], weekday: Weekday): number {
  return steps
    .filter((step) => step.days[weekday] === true)
    .reduce((sum, step) => sum + step.minutes, 0)
}

/** Minutes after midnight as a time; null for a moment on the day before. */
function hhmm(minutes: number): HHMM | null {
  if (minutes < 0) return null
  const two = (value: number) => String(value).padStart(2, '0')
  return `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`
}

/** The fit of one end time of a routine on a weekday; null when no step is active that day.
 * For mornings `end` is the walking or the ride time being checked. */
export function fitOf(
  data: PersonData,
  kind: RoutineKind,
  weekday: Weekday,
  end: HHMM,
): Fit | null {
  const work = workOn(data[kind].steps, weekday)
  const endMinutes = parseHHMM(end)
  if (work === 0 || endMinutes === null) return null
  const start = kind === 'morning' ? (data.morning.days[weekday]?.wake ?? null) : WINDOW_START[kind]
  const startMinutes = start === null ? null : parseHHMM(start)
  const available = startMinutes === null ? null : Math.max(0, endMinutes - startMinutes)
  return {
    work,
    latestStart: hhmm(endMinutes - work),
    start: startMinutes === null ? null : start,
    available,
    fits: available === null || work <= available,
  }
}

/** The end times a routine has on a weekday: the morning's walking and ride time, or the one
 * end time of the afternoon or evening. */
export function endTimesOn(data: PersonData, kind: RoutineKind, weekday: Weekday): HHMM[] {
  const times =
    kind === 'morning'
      ? TRANSPORTS.map((transport) => data.morning.days[weekday]?.[transport] ?? null)
      : [data[kind].endTimes[weekday] ?? null]
  return times.filter((time) => time !== null)
}

/** The one morning time of the weekday that carries the notice: the earliest that does not
 * fit (walking before the ride when they are the same); null when every set time fits.
 * "HH:MM" strings sort like the times they name. */
export function noticedTransport(data: PersonData, weekday: Weekday): Transport | null {
  let noticed: { transport: Transport; end: HHMM } | null = null
  for (const transport of TRANSPORTS) {
    const end = data.morning.days[weekday]?.[transport] ?? null
    if (end === null || fitOf(data, 'morning', weekday, end)?.fits !== false) continue
    if (noticed === null || end < noticed.end) noticed = { transport, end }
  }
  return noticed?.transport ?? null
}

/** The weekdays, in order, on which at least one set end time of the routine does not fit. */
export function unfitWeekdays(data: PersonData, kind: RoutineKind): Weekday[] {
  return WEEKDAYS.filter((weekday) =>
    endTimesOn(data, kind, weekday).some((end) => fitOf(data, kind, weekday, end)?.fits === false),
  )
}
