import { FIVE_MIN_ID } from './chimes'
import {
  everyDay,
  MAX_EXTRA_STEPS,
  type Session,
  type Step,
  type StepPatch,
  type Transport,
} from './model'
import type { Occurrence } from './windows'

/** The stored session when its key matches the occurrence, otherwise a fresh empty one. */
export function sessionFor(stored: Session | null, occurrence: Occurrence): Session {
  if (stored !== null && stored.key === occurrence.sessionKey) return stored
  return { key: occurrence.sessionKey, checked: [], chimed: [], extraSteps: [] }
}

/** Checks the step if it is unchecked, unchecks it if it is checked. */
export function toggleChecked(session: Session, stepId: string): Session {
  const checked = session.checked.includes(stepId)
    ? session.checked.filter((id) => id !== stepId)
    : [...session.checked, stepId]
  return { ...session, checked }
}

/** The session with today's transport switched to `transport`. */
export function withTransport(session: Session, transport: Transport): Session {
  return { ...session, transportOverride: transport }
}

/** The session without check-offs and chimes of steps that no longer exist, and without
 * duplicates, so that the lists cannot grow past what the session schema accepts. */
export function pruneSession(session: Session, stepIds: string[]): Session {
  const exists = new Set(stepIds)
  // Each id once: a tampered list cannot grow past what the schema accepts.
  const unique = (ids: string[]) => [...new Set(ids)]
  return {
    ...session,
    checked: unique(session.checked.filter((id) => exists.has(id))),
    chimed: unique(session.chimed.filter((id) => id === FIVE_MIN_ID || exists.has(id))),
  }
}

/** False when the session already holds MAX_EXTRA_STEPS temporary steps. */
export function canAddExtraStep(session: Session): boolean {
  return session.extraSteps.length < MAX_EXTRA_STEPS
}

/** Appends a temporary step ("Bara idag"), stored with every weekday on. It is last, so its
 * planned start is the end time minus its own minutes: when that has come, the step is
 * recorded as chimed at once and never chimes. Unchanged session when it is full. */
export function addExtraStep(session: Session, step: Step, end: Date, now: Date): Session {
  if (!canAddExtraStep(session)) return session
  const extra: Step = { ...step, days: everyDay() }
  const started = end.getTime() - step.minutes * 60_000 <= now.getTime()
  return {
    ...session,
    extraSteps: [...session.extraSteps, extra],
    chimed:
      started && !session.chimed.includes(step.id) ? [...session.chimed, step.id] : session.chimed,
  }
}

export function updateExtraStep(session: Session, stepId: string, patch: StepPatch): Session {
  return {
    ...session,
    extraSteps: session.extraSteps.map((step) =>
      step.id === stepId ? { ...step, ...patch } : step,
    ),
  }
}

/** Removes a temporary step with its check-off and chime entry. */
export function removeExtraStep(session: Session, stepId: string): Session {
  return {
    ...session,
    extraSteps: session.extraSteps.filter((step) => step.id !== stepId),
    checked: session.checked.filter((id) => id !== stepId),
    chimed: session.chimed.filter((id) => id !== stepId),
  }
}

/** Puts a removed temporary step back at `index`, with its check-off when it had one. Its
 * chime is recorded: a step that comes back never sets off a sound. */
export function restoreExtraStep(
  session: Session,
  step: Step,
  index: number,
  checked: boolean,
): Session {
  if (!canAddExtraStep(session) || session.extraSteps.some(({ id }) => id === step.id)) {
    return session
  }
  return {
    ...session,
    extraSteps: session.extraSteps.toSpliced(index, 0, step),
    checked: checked ? [...session.checked, step.id] : session.checked,
    chimed: session.chimed.includes(step.id) ? session.chimed : [...session.chimed, step.id],
  }
}
