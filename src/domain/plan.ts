import { NU_MOVE_ON_TEXT, NU_SHORT_MARK } from './copy'
import type { Step } from './model'
import { formatHHMM } from './time'

const MINUTE_MS = 60_000

/** The planned start of each of today's steps, in the same order: the end time minus the
 * minutes of that step and of every later step, checked or not. May lie before the window's
 * start; the plan is used for chimes, never to show that someone is behind. */
export function plannedStarts(steps: Step[], end: Date): Date[] {
  const starts: Date[] = []
  let moment = end.getTime()
  for (const step of steps.toReversed()) {
    moment -= step.minutes * MINUTE_MS
    starts.unshift(new Date(moment))
  }
  return starts
}

/** The Nu card's time line. The current step should be done by the end time minus
 * `afterMinutes`, the minutes of the unchecked steps after it, so the time stays put as the
 * clock moves and following it gets the routine done on time:
 * - "5 min · klar senast 07:12" while there is at least the step's time until then,
 * - "🍃 3 min · klar senast 07:12" with the minutes there are when there is less,
 * - a calm nudge without a clock time once that time has come,
 * - only "5 min" from the end time on. */
export function nuTimeText(step: Step, afterMinutes: number, now: Date, end: Date): string {
  const minutes = `${String(step.minutes)} min`
  if (now >= end) return minutes
  const latest = end.getTime() - afterMinutes * MINUTE_MS
  // From the minute on the clock, so the text does not change within the minute it shows.
  const minute = Math.floor(now.getTime() / MINUTE_MS) * MINUTE_MS
  const available = Math.ceil((latest - minute) / MINUTE_MS)
  if (available <= 0) return NU_MOVE_ON_TEXT
  const by = `klar senast ${formatHHMM(new Date(latest))}`
  return available >= step.minutes
    ? `${minutes} · ${by}`
    : `${NU_SHORT_MARK} ${String(available)} min · ${by}`
}
