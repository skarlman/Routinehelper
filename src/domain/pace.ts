import type { Step } from './model.ts'

/** Whether what is left fits in the time that is left. Looks forward only. */
export type Pace = 'onTrack' | 'tight'

/** The pace of an open occurrence. `steps` are today's steps in order and `minutesLeft` the
 * minutes the timer shows. Tight when the unchecked steps after the current (first unchecked)
 * one need all the time that is left: the same moment the Nu card stops showing a finish time
 * for the current step (`nuTimeText`), so the two never disagree. */
export function paceOf(steps: Step[], checked: string[], minutesLeft: number): Pace {
  const unchecked = steps.filter((step) => !checked.includes(step.id))
  const after = unchecked.slice(1).reduce((sum, step) => sum + step.minutes, 0)
  return after >= minutesLeft ? 'tight' : 'onTrack'
}
