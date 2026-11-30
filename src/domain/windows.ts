import type { HHMM, PersonData, RoutineKind, Session, Transport, Weekday } from './model'
import { ROUTINE_KINDS } from './model'
import { addDays, atMinutes, dateKey, parseHHMM, startOfDay, weekdayOf } from './time'
import { todaysSteps } from './today'
import { morningEnd } from './transport'

/** How long morning and evening stay after their end time (product spec: an assumption). */
export const OVERHANG_MIN = 60

export const WINDOW_START: Record<RoutineKind, HHMM> = {
  morning: '05:00',
  afternoon: '13:00',
  evening: '19:00',
}

/** The afternoon has no overhang: it stays until the evening takes over. */
const AFTERNOON_CLOSE: HHMM = '19:00'

/** One routine on one day. The window is half-open: [start, close). */
export interface Occurrence {
  kind: RoutineKind
  /** Local midnight of the day the window starts on (the day the occurrence belongs to). */
  startDay: Date
  start: Date
  end: Date
  close: Date
  /** "<YYYY-MM-DD of startDay>:<kind>", e.g. "2026-11-23:evening". */
  sessionKey: string
  /** The morning's transport that the end time belongs to; null for afternoon and evening. */
  transport: Transport | null
  /** True when the morning has both times that day, so the transport can be switched. */
  canSwitchTransport: boolean
}

/** When a routine ends on a weekday, or null when it has no end time that day. Morning: the
 * time of `override`, of the day's default transport, or the only time that is set. */
function routineEnd(
  data: PersonData,
  kind: RoutineKind,
  weekday: Weekday,
  override?: Transport,
): { endTime: HHMM; transport: Transport | null; canSwitch: boolean } | null {
  if (kind === 'morning') {
    const day = data.morning.days[weekday]
    return day === undefined ? null : morningEnd(day, override)
  }
  const endTime = data[kind].endTimes[weekday] ?? null
  return endTime === null ? null : { endTime, transport: null, canSwitch: false }
}

/** The routine's end time on a weekday. Morning: the time of the day's default transport, or
 * the only time that is set. */
export function endTimeOn(data: PersonData, kind: RoutineKind, weekday: Weekday): HHMM | null {
  return routineEnd(data, kind, weekday)?.endTime ?? null
}

/** The occurrence of `kind` on the calendar day of `day`, or null when the routine has no end
 * time that weekday or none of its steps is active that weekday. A `session` that belongs to
 * this occurrence may carry today's transport override (morning only). */
export function occurrenceOn(
  data: PersonData,
  kind: RoutineKind,
  day: Date,
  session?: Session | null,
): Occurrence | null {
  const startDay = startOfDay(day)
  const weekday = weekdayOf(startDay)
  if (todaysSteps(data, kind, weekday).length === 0) return null
  const sessionKey = `${dateKey(startDay)}:${kind}`
  const override = session?.key === sessionKey ? session.transportOverride : undefined
  const routine = routineEnd(data, kind, weekday, override)

  const endMinutes = routine === null ? null : parseHHMM(routine.endTime)
  const startMinutes = parseHHMM(WINDOW_START[kind])
  const afternoonClose = parseHHMM(AFTERNOON_CLOSE)
  if (routine === null || endMinutes === null || startMinutes === null || afternoonClose === null) {
    return null
  }
  const closeMinutes = kind === 'afternoon' ? afternoonClose : endMinutes + OVERHANG_MIN
  return {
    kind,
    startDay,
    start: atMinutes(startDay, startMinutes),
    end: atMinutes(startDay, endMinutes),
    close: atMinutes(startDay, closeMinutes),
    sessionKey,
    transport: routine.transport,
    canSwitchTransport: routine.canSwitch,
  }
}

/** The open window with the latest start at `now` (including yesterday's evening past
 * midnight), or null. With a `session`, its transport override moves its own morning. */
export function activeOccurrence(
  data: PersonData,
  now: Date,
  session?: Session | null,
): Occurrence | null {
  const candidates = [
    occurrenceOn(data, 'evening', addDays(now, -1)),
    ...ROUTINE_KINDS.map((kind) => occurrenceOn(data, kind, now, session)),
  ]
  let active: Occurrence | null = null
  for (const candidate of candidates) {
    if (candidate === null || now < candidate.start || now >= candidate.close) continue
    if (active === null || candidate.start > active.start) active = candidate
  }
  return active
}

/** True when a stored session belongs to no window that is open at `now`, neither with its
 * transport override nor without it. A switch to the earlier time can close the morning while
 * the default time's window is still open: the session is kept until that has closed too,
 * otherwise the routine would reopen with the default transport. */
export function sessionIsStale(data: PersonData, session: Session | null, now: Date): boolean {
  if (session === null) return false
  return (
    activeOccurrence(data, now, session)?.sessionKey !== session.key &&
    activeOccurrence(data, now)?.sessionKey !== session.key
  )
}
