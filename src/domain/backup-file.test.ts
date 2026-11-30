import { describe, expect, it } from 'vitest'
import type { PersonData } from './model'
import { aPersonData, aStep } from '@/test/builders'
import {
  exportFileName,
  exportText,
  IMPORT_MAX_BYTES,
  parseImport,
  withFreshStepIds,
} from './backup-file'

/** Alex's routines: steps with a catalog id, restricted days and end times on every routine. */
function alexData(): PersonData {
  return aPersonData()
    .withEndTime('morning', 'mon', '07:30')
    .withDrive('mon', '07:45')
    .withDefaultTransport('mon', 'drive')
    .withEndTime('afternoon', 'tue', '17:00')
    .withEndTime('evening', 'all', '20:30')
    .withSteps('morning', [
      aStep()
        .withId('m-a')
        .withEmoji('🧦')
        .withText('Strumpor')
        .withMinutes(4)
        .onDays('mon', 'tue')
        .build(),
      aStep()
        .withId('m-b')
        .withEmoji('🥣')
        .withText('Gröt')
        .withMinutes(12)
        .withCatalogId('breakfast')
        .build(),
    ])
    .build()
}

describe('the import limit (106)', () => {
  it('is 100 kB', () => {
    expect(IMPORT_MAX_BYTES).toBe(100_000)
  })
})

describe('exportFileName (105)', () => {
  it('is rutiner-<local date>.json', () => {
    expect(exportFileName(new Date(2026, 10, 23, 7, 7))).toBe('rutiner-2026-11-23.json')
  })

  it('pads month and day', () => {
    expect(exportFileName(new Date(2027, 0, 5, 12, 0))).toBe('rutiner-2027-01-05.json')
  })

  it('uses the local date late in the evening', () => {
    expect(exportFileName(new Date(2026, 10, 23, 23, 59))).toBe('rutiner-2026-11-23.json')
  })
})

describe('exportText (105)', () => {
  it('is the JSON of the person data', () => {
    const data = alexData()

    expect(JSON.parse(exportText(data))).toEqual(data)
  })

  it('leaves out unknown extra keys such as a name or a session', () => {
    const extended = {
      ...alexData(),
      name: 'Alex',
      avatar: 'fox',
      theme: 'skog',
      checked: ['m-a'],
    }

    const parsed = JSON.parse(exportText(extended)) as Record<string, unknown>

    expect(Object.keys(parsed).sort()).toEqual(['afternoon', 'evening', 'morning', 'schemaVersion'])
  })
})

describe('parseImport (106, 107)', () => {
  it('accepts the text of an export and returns the same routines', () => {
    const data = alexData()

    expect(parseImport(exportText(data))).toEqual({ ok: true, data })
  })

  it('drops unknown keys from the file', () => {
    const text = JSON.stringify({ ...alexData(), name: 'Mallory', extra: { deep: true } })

    const result = parseImport(text)

    expect(result.ok && Object.keys(result.data).sort()).toEqual([
      'afternoon',
      'evening',
      'morning',
      'schemaVersion',
    ])
  })

  it.each([
    ['not JSON', '{nope'],
    ['empty', ''],
    ['JSON null', 'null'],
    ['a JSON list', '[]'],
    ['a JSON string', '"routines"'],
    ['missing its version', JSON.stringify({ morning: {}, afternoon: {}, evening: {} })],
    ['failing validation', JSON.stringify({ ...alexData(), morning: 'x' })],
    [
      'too many steps',
      JSON.stringify(
        aPersonData()
          .withSteps(
            'morning',
            Array.from({ length: 31 }, () => aStep().build()),
          )
          .build(),
      ),
    ],
  ])('reports "unreadable" for a file that is %s', (_name, text) => {
    expect(parseImport(text)).toEqual({ ok: false, reason: 'unreadable' })
  })

  it('reports "newer" for a schemaVersion above the app version', () => {
    const text = JSON.stringify({ ...alexData(), schemaVersion: 3 })

    expect(parseImport(text)).toEqual({ ok: false, reason: 'newer' })
  })
})

describe('withFreshStepIds (107)', () => {
  function counter() {
    let count = 0
    return () => {
      count += 1
      return `fresh-${String(count)}`
    }
  }

  const allSteps = (data: PersonData) => [
    ...data.morning.steps,
    ...data.afternoon.steps,
    ...data.evening.steps,
  ]

  it('gives every step a new id from the generator and no id is used twice', () => {
    const data = alexData()

    const fresh = allSteps(withFreshStepIds(data, counter()))

    expect(fresh).toHaveLength(allSteps(data).length)
    expect(fresh.every((step) => step.id.startsWith('fresh-'))).toBe(true)
    expect(new Set(fresh.map((step) => step.id)).size).toBe(fresh.length)
  })

  it('keeps everything else: emoji, text, minutes, days, catalog id, order and end times', () => {
    const data = alexData()

    const fresh = withFreshStepIds(data, counter())

    const withoutIds = (steps: PersonData['morning']['steps']) =>
      steps.map((step) => Object.fromEntries(Object.entries(step).filter(([key]) => key !== 'id')))
    expect(withoutIds(fresh.morning.steps)).toEqual(withoutIds(data.morning.steps))
    expect(withoutIds(fresh.afternoon.steps)).toEqual(withoutIds(data.afternoon.steps))
    expect(withoutIds(fresh.evening.steps)).toEqual(withoutIds(data.evening.steps))
    expect(fresh.morning.days).toEqual(data.morning.days)
    expect(fresh.afternoon.endTimes).toEqual(data.afternoon.endTimes)
    expect(fresh.evening.endTimes).toEqual(data.evening.endTimes)
    expect(fresh.morning.steps.map((step) => step.catalogId)).toEqual([undefined, 'breakfast'])
  })

  it('does not change the data it was given', () => {
    const data = alexData()
    const before = structuredClone(data)

    withFreshStepIds(data, counter())

    expect(data).toEqual(before)
  })
})
