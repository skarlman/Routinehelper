import type { HHMM, Weekday } from './model.ts'

const MINUTES_PER_DAY = 24 * 60

/** Minutes since midnight for a valid "HH:MM" (00:00–23:59), otherwise null. */
export function parseHHMM(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value)
  if (!match) return null
  return Number(match[1]) * 60 + Number(match[2])
}

function twoDigits(value: number): string {
  return String(value).padStart(2, '0')
}

/** "HH:MM" of a moment in local time. */
export function formatHHMM(moment: Date): HHMM {
  return `${twoDigits(moment.getHours())}:${twoDigits(moment.getMinutes())}`
}

/** Weekday in local time, 0 = Monday … 6 = Sunday. */
export function weekdayOf(moment: Date): Weekday {
  return ((moment.getDay() + 6) % 7) as Weekday
}

/** Local calendar day as "YYYY-MM-DD". */
export function dateKey(moment: Date): string {
  const year = String(moment.getFullYear()).padStart(4, '0')
  return `${year}-${twoDigits(moment.getMonth() + 1)}-${twoDigits(moment.getDate())}`
}

/** Local midnight at the start of the moment's calendar day. */
export function startOfDay(moment: Date): Date {
  return new Date(moment.getFullYear(), moment.getMonth(), moment.getDate())
}

/** The same local calendar day shifted by whole days (DST-safe), at midnight. */
export function addDays(day: Date, days: number): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + days)
}

/** Whole calendar days from the day of `from` to the day of `to` (DST-safe). */
export function daysBetween(from: Date, to: Date): number {
  const utc = (moment: Date) => Date.UTC(moment.getFullYear(), moment.getMonth(), moment.getDate())
  return Math.round((utc(to) - utc(from)) / (MINUTES_PER_DAY * 60_000))
}

/** Local wall-clock time `minutes` after midnight of `day`; 1440 and above roll into the next day. */
export function atMinutes(day: Date, minutes: number): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes)
}
