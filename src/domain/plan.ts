import type { Step } from './model'
import { formatHHMM } from './time'

const MINUTE_MS = 60_000

/** The planned start of each of today's steps, in the same order: the end time minus the
 * minutes of that step and of every later step, checked or not. May lie before the window's
 * start; the plan is only used for chimes, never to show that someone is behind. */
export function plannedStarts(steps: Step[], end: Date): Date[] {
  const starts: Date[] = []
  let moment = end.getTime()
  for (const step of steps.toReversed()) {
    moment -= step.minutes * MINUTE_MS
    starts.unshift(new Date(moment))
  }
  return starts
}

/** The Nu card's time line: "5 min · klar ungefär 07:12" while now + the step's minutes is not
 * past the end time, otherwise only "5 min". */
export function nuTimeText(step: Step, now: Date, end: Date): string {
  const minutes = `${String(step.minutes)} min`
  // From the minute on the clock, so the text does not change within the minute it shows.
  const minute = Math.floor(now.getTime() / MINUTE_MS) * MINUTE_MS
  const done = new Date(minute + step.minutes * MINUTE_MS)
  return done <= end ? `${minutes} · klar ungefär ${formatHHMM(done)}` : minutes
}
