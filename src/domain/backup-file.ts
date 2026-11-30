import { migratePersonData, type Migration } from './migrations'
import { personDataSchema, type PersonData, type Step } from './model'
import { dateKey } from './time'

/** Files above this size are refused before they are read ("100 kB"). */
export const IMPORT_MAX_BYTES = 100_000

/** "rutiner-2026-11-23.json" for the local date. Holds nothing about the person. */
export function exportFileName(date: Date): string {
  return `rutiner-${dateKey(date)}.json`
}

/** The export file: the person's routines and nothing else (unknown keys are dropped). */
export function exportText(data: PersonData): string {
  return JSON.stringify(personDataSchema.parse(data))
}

export type ImportResult =
  { ok: true; data: PersonData } | { ok: false; reason: 'unreadable' | 'newer' }

/** Reads the text of an imported file. The file is untrusted: it is parsed, migrated and
 * validated exactly like a stored value. */
export function parseImport(
  text: string,
  migrations?: Migration[],
  current?: number,
): ImportResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, reason: 'unreadable' }
  }
  const result = migratePersonData(parsed, migrations, current)
  if (result.ok) return { ok: true, data: result.value }
  return { ok: false, reason: result.reason === 'newer' ? 'newer' : 'unreadable' }
}

/** The same routines with a new id for every step, so that nothing from a file is used as an
 * id. Everything else, `catalogId` included, is kept. */
export function withFreshStepIds(data: PersonData, newId: () => string): PersonData {
  const fresh = (steps: Step[]): Step[] => steps.map((step) => ({ ...step, id: newId() }))
  return {
    ...data,
    morning: { ...data.morning, steps: fresh(data.morning.steps) },
    afternoon: { ...data.afternoon, steps: fresh(data.afternoon.steps) },
    evening: { ...data.evening, steps: fresh(data.evening.steps) },
  }
}
