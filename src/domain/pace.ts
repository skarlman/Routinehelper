import type { Step } from './model.ts'

/** Whether what is left fits in the time that is left. Looks forward only. */
export type Pace = 'onTrack' | 'tight'

/** How many minutes the steps after the current one may overshoot the time left before the
 * pace is tight (an assumption): a child who follows the plan to the minute stays on track. */
export const PACE_GRACE_MIN = 3

/** The pace of an open occurrence. `steps` are today's steps in order and `minutesLeft` the
 * minutes the timer shows. The current (first unchecked) step gets the benefit of the doubt:
 * nobody knows when it was begun. Tight when the unchecked steps after it no longer fit. */
export function paceOf(steps: Step[], checked: string[], minutesLeft: number): Pace {
  const unchecked = steps.filter((step) => !checked.includes(step.id))
  const after = unchecked.slice(1).reduce((sum, step) => sum + step.minutes, 0)
  return after - minutesLeft >= PACE_GRACE_MIN ? 'tight' : 'onTrack'
}
