import { ROUTINE_NAME, WEEKDAY_NAME } from './copy'
import { ROUTINE_KINDS, type PersonData } from './model'
import { addDays, daysBetween, formatHHMM, weekdayOf } from './time'
import { occurrenceOn, type Occurrence } from './windows'

/** How many days after today "Nästa:" looks ahead. */
const SEARCH_DAYS = 7

/** "God morgon, Alex 🌞" 05:00–09:59, "Hej, Alex 🌿" 10:00–17:59, "God kväll, Alex 🌙"
 * 18:00–21:59, "God natt, Alex 🌙" 22:00–04:59. */
export function greeting(now: Date, name: string): string {
  const hour = now.getHours()
  if (hour >= 5 && hour < 10) return `God morgon, ${name} 🌞`
  if (hour >= 10 && hour < 18) return `Hej, ${name} 🌿`
  if (hour >= 18 && hour < 22) return `God kväll, ${name} 🌙`
  return `God natt, ${name} 🌙`
}

/** The first occurrence whose window starts after `now`, searching today and the next 7 days. */
export function nextOccurrence(data: PersonData, now: Date): Occurrence | null {
  for (let offset = 0; offset <= SEARCH_DAYS; offset += 1) {
    const day = addDays(now, offset)
    for (const kind of ROUTINE_KINDS) {
      const occurrence = occurrenceOn(data, kind, day)
      if (occurrence !== null && occurrence.start > now) return occurrence
    }
  }
  return null
}

/** "Nästa: Kväll 19:00", "Nästa: Morgon imorgon 05:00" or "Nästa: Kväll söndag 19:00". */
export function nextRoutineText(next: Occurrence, now: Date): string {
  const days = daysBetween(now, next.startDay)
  const dayWord =
    days <= 0
      ? ''
      : days === 1
        ? ' imorgon'
        : ` ${WEEKDAY_NAME[weekdayOf(next.startDay)].toLowerCase()}`
  return `Nästa: ${ROUTINE_NAME[next.kind]}${dayWord} ${formatHHMM(next.start)}`
}
