import { describe, expect, it } from 'vitest'
import { aPersonData, aStep, weekday } from '@/test/builders'
import { paceArt } from './art'
import { parseImport } from './backup-file'
import { defaultPersonData } from './defaults'
import { copyMonday, restoreTimes, setWakeTime, validateWakeTime } from './edit'
import { migratePersonData, PERSON_DATA_VERSION, SCHEMA_VERSION } from './migrations'
import { personDataSchema, type PersonData } from './model'

const MON = weekday('mon')
const WED = weekday('wed')

/** What version 1 stored: no wake-up time on any morning day. */
function storedAtVersion1(): unknown {
  const data = aPersonData()
    .withEndTime('morning', 'mon', '07:30')
    .withDrive('mon', '07:45')
    .withDefaultTransport('mon', 'drive')
    .withEndTime('morning', 'sat', '09:00')
    .withEndTime('afternoon', 'tue', '17:00')
    .withEndTime('evening', 'all', '20:30')
    .withSteps('morning', [
      aStep().withId('x1').withText('Strumpor').withMinutes(4).onDays('mon', 'tue').build(),
      aStep().withId('x2').withText('Frukost').withMinutes(12).build(),
      aStep().withId('x3').withText('Tänder').withMinutes(3).build(),
    ])
    .build()
  return {
    ...data,
    schemaVersion: 1,
    morning: {
      ...data.morning,
      days: data.morning.days.map((day) => ({
        walk: day.walk,
        drive: day.drive,
        defaultTransport: day.defaultTransport,
      })),
    },
  }
}

describe('the person data is at version 2, the rest stays at 1 (96)', () => {
  it('has the version of the stored routines as its own constant', () => {
    expect(PERSON_DATA_VERSION).toBe(2)
  })

  it('keeps the version of the settings and the people list at 1', () => {
    expect(SCHEMA_VERSION).toBe(1)
  })
})

describe('personDataSchema and the wake-up time (88, 96)', () => {
  const accepts = (value: unknown) => personDataSchema.safeParse(value).success
  const withWake = (wake: unknown) => {
    const data = aPersonData().build()
    return {
      ...data,
      morning: { ...data.morning, days: data.morning.days.map((day) => ({ ...day, wake })) },
    }
  }

  it('accepts a day without a wake-up time (null)', () => {
    expect(accepts(withWake(null))).toBe(true)
  })

  it.each(['05:00', '06:50', '12:59'])('accepts the wake-up time %s', (wake) => {
    expect(accepts(withWake(wake))).toBe(true)
  })

  it.each(['04:59', '13:00', '23:59', '00:00', '6:50', 'abc', '07:60', 650])(
    'rejects the wake-up time %s',
    (wake) => {
      expect(accepts(withWake(wake))).toBe(false)
    },
  )

  it('rejects morning days that have no wake field at all', () => {
    const data = aPersonData().build()
    const days = data.morning.days.map((day) => ({
      walk: day.walk,
      drive: day.drive,
      defaultTransport: day.defaultTransport,
    }))

    expect(accepts({ ...data, morning: { ...data.morning, days } })).toBe(false)
  })

  it('rejects schemaVersion 1', () => {
    expect(accepts({ ...aPersonData().build(), schemaVersion: 1 })).toBe(false)
  })

  it('accepts schemaVersion 2', () => {
    expect(accepts({ ...aPersonData().build(), schemaVersion: 2 })).toBe(true)
  })
})

describe('migration of the person data 1 to 2 (96)', () => {
  function migrated(raw: unknown = storedAtVersion1()): PersonData {
    const result = migratePersonData(raw)
    if (!result.ok) throw new Error(`expected a migrated value but got ${result.reason}`)
    return result.value
  }

  it('reports migrated and the new version for data stored at version 1', () => {
    const result = migratePersonData(storedAtVersion1())

    expect(result).toMatchObject({ ok: true, migrated: true })
    expect(result.ok && result.value.schemaVersion).toBe(2)
  })

  it('sets the wake-up time to 06:50 Monday to Friday and 07:30 Saturday and Sunday', () => {
    expect(migrated().morning.days.map((day) => day.wake)).toEqual([
      '06:50',
      '06:50',
      '06:50',
      '06:50',
      '06:50',
      '07:30',
      '07:30',
    ])
  })

  it('keeps the leaving times and the default transport of every day', () => {
    const before = (storedAtVersion1() as PersonData).morning.days

    const after = migrated().morning.days

    expect(after.map((day) => day.walk)).toEqual(before.map((day) => day.walk))
    expect(after.map((day) => day.drive)).toEqual(before.map((day) => day.drive))
    expect(after.map((day) => day.defaultTransport)).toEqual(
      before.map((day) => day.defaultTransport),
    )
    expect(after[MON]).toMatchObject({ walk: '07:30', drive: '07:45', defaultTransport: 'drive' })
  })

  it('keeps the steps and their order, weekdays and minutes', () => {
    const before = storedAtVersion1() as PersonData

    const after = migrated()

    expect(after.morning.steps).toEqual(before.morning.steps)
    expect(after.morning.steps.map((step) => step.id)).toEqual(['x1', 'x2', 'x3'])
  })

  it('keeps the afternoon and the evening as they were', () => {
    const before = storedAtVersion1() as PersonData

    const after = migrated()

    expect(after.afternoon).toEqual(before.afternoon)
    expect(after.evening).toEqual(before.evening)
  })

  it('does not change the stored value it was given', () => {
    const raw = storedAtVersion1()
    const copy = structuredClone(raw)

    migratePersonData(raw)

    expect(raw).toEqual(copy)
  })

  it('does not migrate data that is already at version 2', () => {
    const data = aPersonData().withWake('mon', '06:10').build()

    expect(migratePersonData(data)).toEqual({ ok: true, value: data, migrated: false })
  })

  it('reports "invalid" for version 2 data that has no wake-up time', () => {
    const raw = { ...(storedAtVersion1() as object), schemaVersion: 2 }

    expect(migratePersonData(raw)).toEqual({ ok: false, reason: 'invalid' })
  })

  it('reports "newer" for version 3', () => {
    expect(migratePersonData({ ...aPersonData().build(), schemaVersion: 3 })).toEqual({
      ok: false,
      reason: 'newer',
    })
  })

  it('reports "invalid" for version 1 data of the wrong shape', () => {
    expect(migratePersonData({ schemaVersion: 1, morning: 'x' })).toEqual({
      ok: false,
      reason: 'invalid',
    })
    expect(migratePersonData({ schemaVersion: 1, morning: { steps: [], days: [] } })).toEqual({
      ok: false,
      reason: 'invalid',
    })
  })
})

describe('importing a version 1 file (96)', () => {
  it('migrates it through the same 1 to 2 migration', () => {
    const result = parseImport(JSON.stringify(storedAtVersion1()))

    expect(result.ok).toBe(true)
    expect(result.ok && result.data.schemaVersion).toBe(2)
    expect(result.ok && result.data.morning.days.map((day) => day.wake)).toEqual([
      '06:50',
      '06:50',
      '06:50',
      '06:50',
      '06:50',
      '07:30',
      '07:30',
    ])
  })

  it('imports a version 2 file with its own wake-up times', () => {
    const data = aPersonData().withWake('wed', '06:15').build()

    const result = parseImport(JSON.stringify(data))

    expect(result.ok && result.data.morning.days[WED]?.wake).toBe('06:15')
  })

  it('refuses a version 2 file without wake-up times as unreadable', () => {
    const raw = { ...(storedAtVersion1() as object), schemaVersion: 2 }

    expect(parseImport(JSON.stringify(raw))).toEqual({ ok: false, reason: 'unreadable' })
  })
})

describe('validateWakeTime (88)', () => {
  it.each(['', '   '])('turns the empty input %j into no wake-up time', (input) => {
    expect(validateWakeTime(input)).toEqual({ ok: true, value: null })
  })

  it.each(['05:00', '06:50', '12:59'])('accepts %s', (input) => {
    expect(validateWakeTime(input)).toEqual({ ok: true, value: input })
  })

  it.each(['04:59', '13:00', '00:00', '23:59', '6:50', 'abc', '07:60'])('rejects %s', (input) => {
    const result = validateWakeTime(input)

    expect(result.ok).toBe(false)
    expect(!result.ok && result.message.length).toBeGreaterThan(0)
  })
})

describe('setWakeTime (88)', () => {
  it('sets the wake-up time of one weekday and leaves the other days alone', () => {
    const data = aPersonData().withEndTime('morning', 'wed', '07:30').build()

    const next = setWakeTime(data, WED, '06:40')

    expect(next.morning.days[WED]).toEqual({ ...data.morning.days[WED], wake: '06:40' })
    expect(next.morning.days.filter((_, index) => index !== WED)).toEqual(
      data.morning.days.filter((_, index) => index !== WED),
    )
  })

  it('clears the wake-up time with null', () => {
    const data = aPersonData().withWake('wed', '06:40').build()

    expect(setWakeTime(data, WED, null).morning.days[WED]?.wake).toBeNull()
  })

  it('does not change the data it is given', () => {
    const data = aPersonData().build()

    setWakeTime(data, WED, '06:40')

    expect(data.morning.days[WED]?.wake).toBeNull()
  })

  it('leaves the steps and the other routines as they are', () => {
    const data = aPersonData().build()

    const next = setWakeTime(data, WED, '06:40')

    expect(next.morning.steps).toEqual(data.morning.steps)
    expect(next.afternoon).toEqual(data.afternoon)
    expect(next.evening).toEqual(data.evening)
  })
})

describe('copy Monday carries the wake-up time (88)', () => {
  const week = () =>
    aPersonData()
      .withEndTime('morning', 'mon', '07:30')
      .withWake('mon', '06:40')
      .withWake(['tue', 'sat'], '07:05')
      .build()

  it('copies the wake-up time to Tuesday to Friday and leaves the weekend', () => {
    const copied = copyMonday(week(), 'morning')

    for (const index of [1, 2, 3, 4]) {
      expect(copied.morning.days[index]?.wake).toBe('06:40')
    }
    expect(copied.morning.days[5]?.wake).toBe('07:05')
    expect(copied.morning.days[6]?.wake).toBeNull()
  })

  it('copies an empty Monday wake-up time as well', () => {
    const data = week()
    const monday = data.morning.days[MON]
    if (!monday) throw new Error('builder must create seven morning days')
    monday.wake = null

    expect(copyMonday(data, 'morning').morning.days[1]?.wake).toBeNull()
  })

  it('is undone by restoreTimes', () => {
    const before = week()

    const restored = restoreTimes(copyMonday(before, 'morning'), 'morning', before)

    expect(restored.morning.days).toEqual(before.morning.days)
  })
})

describe('default routines: wake-up and leaving times (109)', () => {
  const defaults = () => {
    let count = 0
    return defaultPersonData(() => `id-${String((count += 1))}`)
  }

  it('is at schema version 2', () => {
    expect(defaults().schemaVersion).toBe(2)
  })

  it('wakes at 06:50 Monday to Friday and 07:30 Saturday and Sunday', () => {
    expect(defaults().morning.days.map((day) => day.wake)).toEqual([
      '06:50',
      '06:50',
      '06:50',
      '06:50',
      '06:50',
      '07:30',
      '07:30',
    ])
  })

  it('has walking 08:00 and a ride 08:15 Monday to Friday and neither at the weekend', () => {
    const days = defaults().morning.days

    expect(days.map((day) => day.walk)).toEqual([
      '08:00',
      '08:00',
      '08:00',
      '08:00',
      '08:00',
      null,
      null,
    ])
    expect(days.map((day) => day.drive)).toEqual([
      '08:15',
      '08:15',
      '08:15',
      '08:15',
      '08:15',
      null,
      null,
    ])
  })

  it('still sums the morning steps to 41 minutes', () => {
    const minutes = defaults().morning.steps.reduce((sum, step) => sum + step.minutes, 0)

    expect(minutes).toBe(41)
  })

  it('parses with the schema', () => {
    expect(personDataSchema.safeParse(defaults()).success).toBe(true)
  })
})

describe('paceArt (113)', () => {
  const having =
    (...names: string[]) =>
    (name: string) =>
      names.includes(name)

  it('is the calm picture for on track when the manifest has it', () => {
    expect(paceArt('onTrack', having('pace-calm.webp'))).toBe('pace-calm.webp')
  })

  it('is the go picture for tight when the manifest has it', () => {
    expect(paceArt('tight', having('pace-go.webp'))).toBe('pace-go.webp')
  })

  it('is null when the picture is not in the manifest, so the emoji is shown', () => {
    expect(paceArt('onTrack', having('pace-go.webp'))).toBeNull()
    expect(paceArt('tight', having('pace-calm.webp'))).toBeNull()
    expect(paceArt('tight', having())).toBeNull()
  })
})
