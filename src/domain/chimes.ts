import type { Step } from './model'
import { plannedStarts } from './plan'

export type Chime = 'step' | 'five-min'

/** The entry in `Session.chimed` that records the five-minute chime. */
export const FIVE_MIN_ID = 'five-min'

const FIVE_MINUTES_MS = 5 * 60_000

export interface ChimeInput {
  /** Today's steps of the open occurrence. */
  steps: Step[]
  checked: string[]
  chimed: string[]
  end: Date
  now: Date
}

export interface ChimeDecision {
  /** At most one chime per evaluation; the five-minute chime wins. */
  play: Chime | null
  /** What `Session.chimed` should hold now; the input's own array when nothing was added.
   * Entries are recorded whether or not a sound is heard. */
  chimed: string[]
}

/** Decides the chime at one moment. A step chimes once when its planned start has come and it
 * is unchecked; the five-minute chime plays once in the last five minutes while a step is
 * unchecked. Nothing plays when everything is checked, or at or after the end time. */
export function decideChime({ steps, checked, chimed, end, now }: ChimeInput): ChimeDecision {
  const unchecked = steps.filter((step) => !checked.includes(step.id))
  if (unchecked.length === 0 || now >= end) return { play: null, chimed }

  const starts = plannedStarts(steps, end)
  const due = steps.filter((step, index) => {
    const start = starts[index]
    return (
      start !== undefined && start <= now && !checked.includes(step.id) && !chimed.includes(step.id)
    )
  })
  const fiveMinutes =
    now.getTime() >= end.getTime() - FIVE_MINUTES_MS && !chimed.includes(FIVE_MIN_ID)
  if (due.length === 0 && !fiveMinutes) return { play: null, chimed }

  return {
    play: fiveMinutes ? 'five-min' : 'step',
    chimed: [...chimed, ...due.map((step) => step.id), ...(fiveMinutes ? [FIVE_MIN_ID] : [])],
  }
}
