const DISC_MINUTES = 60

/** Whole minutes until `end`, rounded up. Zero or negative once the end time has passed. */
export function remainingMinutes(end: Date, now: Date): number {
  return Math.ceil((end.getTime() - now.getTime()) / 60_000)
}

/** Filled part of the 60-minute disc: 1 above 60 minutes, otherwise minutes / 60, never below 0. */
export function discFraction(minutes: number): number {
  return Math.min(Math.max(minutes, 0), DISC_MINUTES) / DISC_MINUTES
}

/** "23 min kvar" up to 60 minutes; above that "2 tim 20 min kvar" or "2 tim kvar". */
export function remainingText(minutes: number): string {
  if (minutes <= DISC_MINUTES) return `${String(minutes)} min kvar`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0 ? `${String(hours)} tim kvar` : `${String(hours)} tim ${String(rest)} min kvar`
}
