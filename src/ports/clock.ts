export interface Clock {
  now(): Date
}

/** The real clock. */
export const systemClock: Clock = {
  now: () => new Date(),
}

/** A clock that runs `offsetMs` ahead of (or behind) `base`. Used by the preview panel. */
export function offsetClock(base: Clock, offsetMs: number): Clock {
  return { now: () => new Date(base.now().getTime() + offsetMs) }
}
