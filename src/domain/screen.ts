import {
  END_WORD,
  ROUTINE_NAME,
  TIME_UP_TEXT,
  TRANSPORT_SWITCH_LABEL,
  TRANSPORT_TEXT,
} from './copy'
import type { PersonData, Session, Step, Transport } from './model'
import { paceOf, type Pace } from './pace'
import { nuTimeText } from './plan'
import { greeting, nextOccurrence, nextRoutineText } from './rest'
import { sessionFor } from './session'
import { formatHHMM } from './time'
import { discFraction, remainingMinutes, remainingText } from './timer'
import { occurrenceSteps } from './today'
import { activeOccurrence, type Occurrence } from './windows'

export interface StepView {
  step: Step
  checked: boolean
  /** True for a temporary step of this occurrence ("Bara idag"). */
  temporary: boolean
}

/** The morning's transport today. */
export interface TransportView {
  /** "🚶 Du går" or "🚗 Skjuts". */
  text: string
  /** The accessible name of the switch button, or null when only one time is set (plain text). */
  switchLabel: string | null
  /** The transport a switch leads to. */
  other: Transport
}

interface RoutineScreen {
  occurrence: Occurrence
  /** "Morgon · Iväg 07:30", with the end time that applies. */
  header: string
  /** Null for afternoon and evening. */
  transport: TransportView | null
  /** All of today's steps in stored order, including the current one. */
  steps: StepView[]
}

/** What the screen shows at one moment. The views render this and hold no time logic. */
export type ScreenState =
  | { view: 'rest'; greeting: string; next: string | null }
  | (RoutineScreen & {
      view: 'active'
      current: Step
      /** The Nu card's time line, see `nuTimeText`. */
      nuTime: string
      remaining: { minutes: number; fraction: number; text: string }
      /** Whether what is left fits in the time left. Derived, never stored. */
      pace: Pace
    })
  | (RoutineScreen & { view: 'timeUp'; current: Step; nuTime: string; message: string })
  | (RoutineScreen & { view: 'allDone' })

/** `session` is the stored session, possibly stale or null; stale sessions and check-offs for
 * steps that no longer exist are ignored, and its transport override applies to its own
 * morning. `name` is the current person's, for the greeting. */
export function screenState(
  data: PersonData,
  session: Session | null,
  now: Date,
  name: string,
): ScreenState {
  const occurrence = activeOccurrence(data, now, session)
  if (occurrence === null) {
    const next = nextOccurrence(data, now)
    return {
      view: 'rest',
      greeting: greeting(now, name),
      next: next === null ? null : nextRoutineText(next, now),
    }
  }

  const { kind } = occurrence
  const own = sessionFor(session, occurrence)
  const checked = new Set(own.checked)
  const temporary = new Set(own.extraSteps.map((step) => step.id))
  const steps = occurrenceSteps(data, occurrence, own).map((step) => ({
    step,
    checked: checked.has(step.id),
    temporary: temporary.has(step.id),
  }))
  const { transport } = occurrence
  const routine: RoutineScreen = {
    occurrence,
    header: `${ROUTINE_NAME[kind]} · ${END_WORD[kind]} ${formatHHMM(occurrence.end)}`,
    transport:
      transport === null
        ? null
        : {
            text: TRANSPORT_TEXT[transport],
            switchLabel: occurrence.canSwitchTransport ? TRANSPORT_SWITCH_LABEL[transport] : null,
            other: transport === 'walk' ? 'drive' : 'walk',
          },
    steps,
  }

  const current = steps.find((entry) => !entry.checked)?.step
  if (current === undefined) return { ...routine, view: 'allDone' }

  // Every other unchecked step still has to fit after the current one.
  const after = steps
    .filter((entry) => !entry.checked && entry.step !== current)
    .reduce((sum, entry) => sum + entry.step.minutes, 0)
  const nuTime = nuTimeText(current, after, now, occurrence.end)
  const minutes = remainingMinutes(occurrence.end, now)
  if (minutes <= 0) {
    return { ...routine, view: 'timeUp', current, nuTime, message: TIME_UP_TEXT[kind] }
  }
  return {
    ...routine,
    view: 'active',
    current,
    nuTime,
    remaining: { minutes, fraction: discFraction(minutes), text: remainingText(minutes) },
    pace: paceOf(
      steps.map((entry) => entry.step),
      own.checked,
      minutes,
    ),
  }
}
