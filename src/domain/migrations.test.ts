import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { aPerson, aPersonData } from '@/test/builders'
import {
  migrateApp,
  migratePersonData,
  runChain,
  SCHEMA_VERSION,
  type Migration,
} from './migrations'

/** An invented document: `trail` records which migrations touched it, in order. */
interface Doc {
  schemaVersion: 3
  steps: string[]
  trail: string[]
}

const docSchema = z.object({
  schemaVersion: z.literal(3),
  steps: z.array(z.string()),
  trail: z.array(z.string()),
})

const oneToTwo: Migration = (value) => {
  const doc = value as { steps: string[]; trail: string[] }
  return { ...doc, schemaVersion: 2, trail: [...doc.trail, '1to2'] }
}
const twoToThree: Migration = (value) => {
  const doc = value as { steps: string[]; trail: string[] }
  return { ...doc, schemaVersion: 3, trail: [...doc.trail, '2to3'] }
}

function chain(raw: unknown, migrations: Migration[] = [oneToTwo, twoToThree], current = 3) {
  return runChain<Doc>(raw, {
    version: (raw as { schemaVersion?: unknown }).schemaVersion,
    migrations,
    current,
    schema: docSchema,
  })
}

const storedAt = (version: number) => ({
  schemaVersion: version,
  steps: ['wake', 'dress', 'eat'],
  trail: [] as string[],
})

describe('the schema version is 1 (96)', () => {
  it('starts at version 1', () => {
    expect(SCHEMA_VERSION).toBe(1)
  })
})

describe('runChain: migrating from older versions (97)', () => {
  it('runs 1 to 2 and then 2 to 3, in that order, for a value stored at version 1', () => {
    const result = chain(storedAt(1))

    expect(result).toMatchObject({ ok: true, migrated: true })
    expect(result.ok && result.value.trail).toEqual(['1to2', '2to3'])
    expect(result.ok && result.value.schemaVersion).toBe(3)
  })

  it('runs only 2 to 3 for a value stored at version 2', () => {
    const result = chain(storedAt(2))

    expect(result.ok && result.value.trail).toEqual(['2to3'])
  })

  it('keeps the steps and their order through the migrations', () => {
    const result = chain(storedAt(1))

    expect(result.ok && result.value.steps).toEqual(['wake', 'dress', 'eat'])
  })

  it('runs no migration and reports migrated false for a value at the current version', () => {
    const migrations = [vi.fn(oneToTwo), vi.fn(twoToThree)]

    const result = chain(storedAt(3), migrations)

    expect(result).toMatchObject({ ok: true, migrated: false })
    expect(migrations[0]).not.toHaveBeenCalled()
    expect(migrations[1]).not.toHaveBeenCalled()
  })

  it('only applies migrations up to the app version', () => {
    const second = vi.fn(twoToThree)
    const result = runChain(storedAt(1), {
      version: 1,
      migrations: [oneToTwo, second],
      current: 2,
      schema: z.object({ schemaVersion: z.literal(2), trail: z.array(z.string()) }),
    })

    expect(result.ok && result.value.trail).toEqual(['1to2'])
    expect(second).not.toHaveBeenCalled()
  })
})

describe('runChain: values it cannot use (98)', () => {
  it('reports "newer" for a version above the app version without running anything', () => {
    const migration = vi.fn(twoToThree)

    expect(chain(storedAt(4), [oneToTwo, migration])).toEqual({ ok: false, reason: 'newer' })
    expect(migration).not.toHaveBeenCalled()
  })

  it.each([
    ['zero', 0],
    ['negative', -1],
    ['fractional', 1.5],
    ['text', '1'],
    ['null', null],
    ['missing', undefined],
  ])('reports "invalid" when the stored version is %s', (_name, version) => {
    const result = runChain(storedAt(1), {
      version,
      migrations: [oneToTwo, twoToThree],
      current: 3,
      schema: docSchema,
    })

    expect(result).toEqual({ ok: false, reason: 'invalid' })
  })

  it('reports "invalid" when a migration throws', () => {
    const broken: Migration = () => {
      throw new Error('cannot migrate')
    }

    expect(chain(storedAt(1), [broken, twoToThree])).toEqual({ ok: false, reason: 'invalid' })
  })

  it('reports "invalid" when the migrated value fails the schema', () => {
    const wrongShape: Migration = (value) => ({
      ...(value as object),
      schemaVersion: 2,
      steps: 'x',
    })

    expect(chain(storedAt(1), [wrongShape, twoToThree])).toEqual({ ok: false, reason: 'invalid' })
  })

  it('reports "invalid" when a value at the current version fails the schema', () => {
    expect(chain({ schemaVersion: 3, steps: 'not a list', trail: [] })).toEqual({
      ok: false,
      reason: 'invalid',
    })
  })
})

describe('migratePersonData (97)', () => {
  it('accepts valid stored data at the current version without migrating', () => {
    const data = aPersonData().build()

    expect(migratePersonData(data)).toEqual({ ok: true, value: data, migrated: false })
  })

  it('drops unknown keys', () => {
    const data = aPersonData().build()

    const result = migratePersonData({ ...data, name: 'Mallory' })

    expect(result.ok && Object.keys(result.value).sort()).toEqual([
      'afternoon',
      'evening',
      'morning',
      'schemaVersion',
    ])
  })

  it('reports "newer" for schemaVersion 3', () => {
    expect(migratePersonData({ ...aPersonData().build(), schemaVersion: 3 })).toEqual({
      ok: false,
      reason: 'newer',
    })
  })

  it.each([
    ['not an object', 'text'],
    ['null', null],
    ['a list', []],
    ['missing its version', { morning: {}, afternoon: {}, evening: {} }],
    ['failing validation', { ...aPersonData().build(), morning: 'x' }],
  ])('reports "invalid" for data that is %s', (_name, raw) => {
    expect(migratePersonData(raw)).toEqual({ ok: false, reason: 'invalid' })
  })
})

describe('migrateApp (97)', () => {
  const settings = { schemaVersion: 1, currentPersonId: 'person-1', soundOn: true }
  const people = [aPerson().build()]

  it('accepts valid settings and people without migrating', () => {
    expect(migrateApp({ settings, people })).toEqual({
      ok: true,
      value: { settings, people },
      migrated: false,
    })
  })

  it.each([
    ['both missing', undefined, undefined, null, []],
    ['both null', null, undefined, null, []],
    ['settings missing', undefined, people, null, people],
    ['people missing', settings, undefined, settings, []],
  ])('handles %s', (_name, rawSettings, rawPeople, expectedSettings, expectedPeople) => {
    const result = migrateApp({ settings: rawSettings, people: rawPeople })

    expect(result.ok && result.value).toEqual({
      settings: expectedSettings,
      people: expectedPeople,
    })
  })

  it('reports "invalid" for settings that fail validation', () => {
    expect(migrateApp({ settings: { ...settings, soundOn: 'yes' }, people })).toEqual({
      ok: false,
      reason: 'invalid',
    })
  })

  it('reports "invalid" for a people list that fails validation', () => {
    const unnamed = [{ id: 'person-1', name: '', avatar: 'fox', theme: 'akvarell' }]

    expect(migrateApp({ settings, people: unnamed })).toEqual({ ok: false, reason: 'invalid' })
  })

  it('reports "newer" when the settings have a schemaVersion above the app version', () => {
    expect(migrateApp({ settings: { ...settings, schemaVersion: 2 }, people })).toEqual({
      ok: false,
      reason: 'newer',
    })
  })

  it('hands each migration the settings and the people together', () => {
    const migration = vi.fn((value: unknown) => value)

    const result = migrateApp({ settings, people }, [migration], 2)

    expect(migration).toHaveBeenCalledTimes(1)
    expect(migration).toHaveBeenCalledWith({ settings, people })
    expect(result).toMatchObject({ ok: true, migrated: true })
  })
})
