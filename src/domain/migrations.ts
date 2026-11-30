import { z } from 'zod'
import {
  peopleSchema,
  personDataSchema,
  settingsSchema,
  type Person,
  type PersonData,
  type Settings,
} from './model'

/** The version of the settings and the people list (`Settings.schemaVersion`). The shapes are
 * frozen: any change needs a new version and a migration.
 *
 * Before the first migration of these is written: the people list has no version of its own.
 * It is versioned by the settings, and missing or unreadable settings count as version 1,
 * which would run 1 → 2 over a list that is already at version 2. Give the list its own
 * version (or make the migration recognise a migrated list) as part of that change. */
export const SCHEMA_VERSION = 1

/** The version of one person's stored routines (`PersonData.schemaVersion`). Frozen in the
 * same way; its migrations are `PERSON_DATA_MIGRATIONS`. */
export const PERSON_DATA_VERSION = 2

/** `migrations[i]` turns a value of version i+1 into version i+2. */
export type Migration = (value: unknown) => unknown

export type ChainResult<T> =
  { ok: true; value: T; migrated: boolean } | { ok: false; reason: 'invalid' | 'newer' }

/** Brings an untrusted stored value from its stored version to `current` by applying the
 * migrations n → n+1 in order, then validates it. "newer": the value was stored by a later
 * version of the app. "invalid": everything else that cannot be used. */
export function runChain<T>(
  raw: unknown,
  options: { version: unknown; migrations: Migration[]; current: number; schema: z.ZodType<T> },
): ChainResult<T> {
  const { version, migrations, current, schema } = options
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { ok: false, reason: 'invalid' }
  }
  if (version > current) return { ok: false, reason: 'newer' }
  let value = raw
  try {
    for (let from = version; from < current; from += 1) {
      const migration = migrations[from - 1]
      if (migration === undefined) return { ok: false, reason: 'invalid' }
      value = migration(value)
    }
  } catch {
    return { ok: false, reason: 'invalid' }
  }
  const result = schema.safeParse(value)
  if (!result.success) return { ok: false, reason: 'invalid' }
  return { ok: true, value: result.data, migrated: version < current }
}

function versionOf(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null) return undefined
  return (raw as { schemaVersion?: unknown }).schemaVersion
}

/** What routines stored before wake-up times existed get: index = Weekday. Frozen with the
 * migration; the defaults of new people live in the catalog. */
const WAKE_AT_VERSION_2 = ['06:50', '06:50', '06:50', '06:50', '06:50', '07:30', '07:30']

const morningDaysShape = z.looseObject({
  morning: z.looseObject({ days: z.array(z.looseObject({})) }),
})

/** 1 → 2: every morning day gets a wake-up time. Nothing else changes; a value of another
 * shape throws and is reported as invalid by the chain. */
function addWakeTimes(value: unknown): unknown {
  const data = morningDaysShape.parse(value)
  const days = data.morning.days.map((day, index) => ({
    ...day,
    wake: WAKE_AT_VERSION_2[index] ?? null,
  }))
  return { ...data, schemaVersion: 2, morning: { ...data.morning, days } }
}

/** `PERSON_DATA_MIGRATIONS[i]` turns routines of version i+1 into version i+2. */
export const PERSON_DATA_MIGRATIONS: Migration[] = [addWakeTimes]

/** The chain over one person's stored routines. */
export function migratePersonData(
  raw: unknown,
  migrations: Migration[] = PERSON_DATA_MIGRATIONS,
  current: number = PERSON_DATA_VERSION,
): ChainResult<PersonData> {
  return runChain(raw, { version: versionOf(raw), migrations, current, schema: personDataSchema })
}

export interface AppData {
  /** Null when no settings are stored. */
  settings: Settings | null
  people: Person[]
}

const appDataSchema: z.ZodType<AppData> = z.object({
  settings: settingsSchema.nullable(),
  people: peopleSchema,
})

/** The chain over the settings and the people list together, versioned by the settings.
 * Missing settings count as version 1; a missing people list is empty. Each migration receives
 * and returns `{ settings, people }`. */
export function migrateApp(
  raw: { settings: unknown; people: unknown },
  migrations: Migration[] = [],
  current: number = SCHEMA_VERSION,
): ChainResult<AppData> {
  const settings = raw.settings ?? null
  const people = raw.people ?? []
  const version = settings === null ? 1 : versionOf(settings)
  return runChain({ settings, people }, { version, migrations, current, schema: appDataSchema })
}
