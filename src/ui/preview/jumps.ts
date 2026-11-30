import type { HHMM, PersonData, RoutineKind, Weekday } from '@/domain/model'
import { addDays, atMinutes, parseHHMM, startOfDay, weekdayOf } from '@/domain/time'
import { occurrenceOn } from '@/domain/windows'

const SEARCH_DAYS = 7
/** A routine jump lands this long before the end time, so the disc is half full. */
const MINUTES_BEFORE_END = 30
/** No window can be open at 03:00: evenings close by 00:59 and mornings open at 05:00. */
const REST_MINUTES = 3 * 60

/** `time` on `weekday` of the Monday–Sunday week that contains `realNow`. */
export function momentInWeek(realNow: Date, weekday: Weekday, time: HHMM): Date {
  const monday = addDays(realNow, -weekdayOf(realNow))
  return atMinutes(addDays(monday, weekday), parseHHMM(time) ?? 0)
}

/** Quick-jump target. For a routine: 30 minutes before the end time of its nearest occurrence,
 * searching from the day of `now` and 7 days forward; null when it occurs on no day. For
 * 'rest': 03:00 on the day of `now`. */
export function jumpTarget(data: PersonData, target: RoutineKind | 'rest', now: Date): Date | null {
  if (target === 'rest') return atMinutes(startOfDay(now), REST_MINUTES)
  for (let offset = 0; offset <= SEARCH_DAYS; offset += 1) {
    const occurrence = occurrenceOn(data, target, addDays(now, offset))
    if (occurrence !== null) {
      return new Date(occurrence.end.getTime() - MINUTES_BEFORE_END * 60_000)
    }
  }
  return null
}
