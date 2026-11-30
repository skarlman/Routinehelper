import type { PersonData, RoutineKind, Session, Step, Weekday } from './model'
import { weekdayOf } from './time'
import type { Occurrence } from './windows'

/** Today's steps of a routine: the steps that are active on `weekday`, in stored order. They
 * decide whether the routine occurs; temporary steps do not. */
export function todaysSteps(data: PersonData, kind: RoutineKind, weekday: Weekday): Step[] {
  return data[kind].steps.filter((step) => step.days[weekday] === true)
}

/** Everything to do in an occurrence: today's steps of the routine, followed by the temporary
 * steps of the session that belongs to it. */
export function occurrenceSteps(
  data: PersonData,
  occurrence: Occurrence,
  session: Session | null,
): Step[] {
  const routine = todaysSteps(data, occurrence.kind, weekdayOf(occurrence.startDay))
  const extras = session?.key === occurrence.sessionKey ? session.extraSteps : []
  return [...routine, ...extras]
}
