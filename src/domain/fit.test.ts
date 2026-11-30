import { describe, expect, it } from 'vitest'
import { aPersonData, aStep, weekday } from '@/test/builders'
import { defaultPersonData } from './defaults'
import { fitOf, noticedTransport, unfitWeekdays, workOn } from './fit'
import { ROUTINE_KINDS } from './model'

const MON = weekday('mon')
const TUE = weekday('tue')
const WED = weekday('wed')
const THU = weekday('thu')

/** A morning of two steps, 10 + 20 = 30 minutes, every weekday. */
const thirtyMinutes = () => [
  aStep().withId('s1').withMinutes(10).build(),
  aStep().withId('s2').withMinutes(20).build(),
]

describe('workOn: the minutes of the steps active that weekday (90)', () => {
  it('sums the minutes of the steps that are active on the weekday', () => {
    const steps = [
      aStep().withMinutes(10).onDays('mon', 'tue').build(),
      aStep().withMinutes(5).build(),
      aStep().withMinutes(7).onDays('wed').build(),
    ]

    expect(workOn(steps, MON)).toBe(15)
    expect(workOn(steps, WED)).toBe(12)
  })

  it('is 0 when no step is active that weekday', () => {
    const steps = [aStep().withMinutes(10).onDays('mon').build()]

    expect(workOn(steps, TUE)).toBe(0)
  })

  it('is 0 for a routine without steps', () => {
    expect(workOn([], MON)).toBe(0)
  })
})

describe('fitOf: a morning (88, 90, 94)', () => {
  const data = (wake: string | null) =>
    aPersonData().withSteps('morning', thirtyMinutes()).withWake('mon', wake).build()

  it('gives the work and the latest start as end time minus work', () => {
    const fit = fitOf(data(null), 'morning', MON, '07:30')

    expect(fit).toMatchObject({ work: 30, latestStart: '07:00' })
  })

  it('has no start, no available time and fits when the day has no wake-up time', () => {
    expect(fitOf(data(null), 'morning', MON, '07:30')).toEqual({
      work: 30,
      latestStart: '07:00',
      start: null,
      available: null,
      fits: true,
    })
  })

  it('uses the wake-up time of that weekday as the start', () => {
    expect(fitOf(data('06:30'), 'morning', MON, '07:30')).toEqual({
      work: 30,
      latestStart: '07:00',
      start: '06:30',
      available: 60,
      fits: true,
    })
  })

  it('does not use the wake-up time of another weekday', () => {
    const other = aPersonData()
      .withSteps('morning', thirtyMinutes())
      .withWake('tue', '07:20')
      .build()

    expect(fitOf(other, 'morning', MON, '07:30')).toMatchObject({ start: null, fits: true })
  })

  it('fits when start plus work is exactly the end time', () => {
    expect(fitOf(data('07:00'), 'morning', MON, '07:30')).toMatchObject({
      available: 30,
      fits: true,
    })
  })

  it('does not fit one minute short', () => {
    expect(fitOf(data('07:01'), 'morning', MON, '07:30')).toMatchObject({
      available: 29,
      fits: false,
    })
  })

  it('checks each transport time on its own: the walking time does not fit, the ride time does', () => {
    const wake = data('07:00')

    expect(fitOf(wake, 'morning', MON, '07:20')).toMatchObject({ available: 20, fits: false })
    expect(fitOf(wake, 'morning', MON, '07:45')).toMatchObject({ available: 45, fits: true })
  })

  it('has no room at all when the wake-up time equals the end time', () => {
    expect(fitOf(data('07:30'), 'morning', MON, '07:30')).toMatchObject({
      available: 0,
      fits: false,
    })
  })

  it('never reports less than 0 minutes when the wake-up time is after the end time', () => {
    expect(fitOf(data('07:40'), 'morning', MON, '07:30')).toMatchObject({
      available: 0,
      fits: false,
    })
  })

  it('counts only the steps active that weekday', () => {
    const steps = [aStep().withMinutes(10).build(), aStep().withMinutes(20).onDays('tue').build()]
    const mixed = aPersonData().withSteps('morning', steps).build()

    expect(fitOf(mixed, 'morning', MON, '07:30')).toMatchObject({ work: 10, latestStart: '07:20' })
    expect(fitOf(mixed, 'morning', TUE, '07:30')).toMatchObject({ work: 30, latestStart: '07:00' })
  })

  it('is null when no step is active that weekday', () => {
    const steps = [aStep().withMinutes(10).onDays('tue').build()]
    const onlyTuesday = aPersonData().withSteps('morning', steps).build()

    expect(fitOf(onlyTuesday, 'morning', MON, '07:30')).toBeNull()
  })
})

describe('fitOf: afternoon is checked against 13:00 and evening against 19:00 (90)', () => {
  const afternoonSteps = () => [aStep().withMinutes(15).build(), aStep().withMinutes(20).build()]

  it('starts the afternoon at 13:00', () => {
    const data = aPersonData().withSteps('afternoon', afternoonSteps()).build()

    expect(fitOf(data, 'afternoon', MON, '14:00')).toEqual({
      work: 35,
      latestStart: '13:25',
      start: '13:00',
      available: 60,
      fits: true,
    })
  })

  it('does not fit an afternoon whose end time leaves less room than the steps need', () => {
    const data = aPersonData().withSteps('afternoon', afternoonSteps()).build()

    expect(fitOf(data, 'afternoon', MON, '13:30')).toMatchObject({ available: 30, fits: false })
  })

  it('starts the evening at 19:00', () => {
    const steps = [aStep().withMinutes(5).build(), aStep().withMinutes(3).build()]
    const data = aPersonData().withSteps('evening', steps).build()

    expect(fitOf(data, 'evening', MON, '19:30')).toEqual({
      work: 8,
      latestStart: '19:22',
      start: '19:00',
      available: 30,
      fits: true,
    })
    expect(fitOf(data, 'evening', MON, '19:05')).toMatchObject({ available: 5, fits: false })
  })

  it('is null for an afternoon without active steps that weekday', () => {
    const steps = [aStep().withMinutes(10).onDays('mon').build()]
    const data = aPersonData().withSteps('afternoon', steps).build()

    expect(fitOf(data, 'afternoon', TUE, '17:00')).toBeNull()
  })
})

describe('unfitWeekdays (92)', () => {
  it('lists, in order, the weekdays whose end time does not fit', () => {
    const data = aPersonData()
      .withSteps('morning', thirtyMinutes())
      .withEndTime('morning', ['mon', 'tue', 'thu'], '07:30')
      .withWake('mon', '06:30')
      .withWake('tue', '07:15')
      .withWake('thu', '07:20')
      .build()

    expect(unfitWeekdays(data, 'morning')).toEqual([TUE, THU])
  })

  it('includes a weekday when only the ride time does not fit', () => {
    const data = aPersonData()
      .withSteps('morning', thirtyMinutes())
      .withEndTime('morning', 'mon', '08:00')
      .withDrive('mon', '07:10')
      .withWake('mon', '06:50')
      .build()

    expect(unfitWeekdays(data, 'morning')).toEqual([MON])
  })

  it('includes a weekday when only the walking time does not fit', () => {
    const data = aPersonData()
      .withSteps('morning', thirtyMinutes())
      .withEndTime('morning', 'mon', '07:10')
      .withDrive('mon', '08:00')
      .withWake('mon', '06:50')
      .build()

    expect(unfitWeekdays(data, 'morning')).toEqual([MON])
  })

  it('never includes a weekday that has a wake-up time but no end time', () => {
    const data = aPersonData()
      .withSteps('morning', thirtyMinutes())
      .withWake('all', '07:59')
      .build()

    expect(unfitWeekdays(data, 'morning')).toEqual([])
  })

  it('never includes a weekday without active steps', () => {
    const steps = [aStep().withMinutes(30).onDays('tue').build()]
    const data = aPersonData()
      .withSteps('morning', steps)
      .withEndTime('morning', 'mon', '07:30')
      .withWake('mon', '07:29')
      .build()

    expect(unfitWeekdays(data, 'morning')).toEqual([])
  })

  it('checks the afternoon against 13:00', () => {
    const steps = [aStep().withMinutes(15).build(), aStep().withMinutes(20).build()]
    const data = aPersonData()
      .withSteps('afternoon', steps)
      .withEndTime('afternoon', 'wed', '13:20')
      .withEndTime('afternoon', 'fri', '14:00')
      .build()

    expect(unfitWeekdays(data, 'afternoon')).toEqual([WED])
  })

  it('checks the evening against 19:00', () => {
    const steps = [aStep().withMinutes(30).build()]
    const data = aPersonData()
      .withSteps('evening', steps)
      .withEndTime('evening', 'sun', '19:20')
      .build()

    expect(unfitWeekdays(data, 'evening')).toEqual([weekday('sun')])
  })

  it('is empty when no end time is set', () => {
    for (const kind of ROUTINE_KINDS) {
      expect(unfitWeekdays(aPersonData().build(), kind)).toEqual([])
    }
  })
})

describe('the default routines fit (110)', () => {
  const defaults = () => {
    let count = 0
    return defaultPersonData(() => `id-${String((count += 1))}`)
  }

  it.each(ROUTINE_KINDS)('leaves no weekday of the default %s that does not fit', (kind) => {
    expect(unfitWeekdays(defaults(), kind)).toEqual([])
  })

  it('gives the default Monday morning 41 minutes of work in the 70 minutes from wake-up to leaving', () => {
    expect(fitOf(defaults(), 'morning', MON, '08:00')).toMatchObject({
      work: 41,
      start: '06:50',
      available: 70,
      fits: true,
    })
  })
})

describe('fitOf: more work than there is day before the end time', () => {
  it('has no latest start instead of a time on the day before', () => {
    const long = Array.from({ length: 7 }, (_, index) =>
      aStep()
        .withId(`long-${String(index)}`)
        .withMinutes(60)
        .build(),
    )
    const data = aPersonData().withSteps('morning', long).build()

    expect(fitOf(data, 'morning', MON, '06:00')).toMatchObject({ work: 420, latestStart: null })
  })

  it('still has one when the work ends exactly at midnight', () => {
    const six = Array.from({ length: 6 }, (_, index) =>
      aStep()
        .withId(`long-${String(index)}`)
        .withMinutes(60)
        .build(),
    )
    const data = aPersonData().withSteps('morning', six).build()

    expect(fitOf(data, 'morning', MON, '06:00')).toMatchObject({ latestStart: '00:00' })
  })
})

describe('noticedTransport: the one morning time of a weekday that carries the notice (91)', () => {
  const morning = (walk: string | null, drive: string | null) => {
    let data = aPersonData().withSteps('morning', thirtyMinutes()).withWake('mon', '07:00')
    if (walk !== null) data = data.withEndTime('morning', 'mon', walk)
    if (drive !== null) data = data.withDrive('mon', drive)
    return data.build()
  }

  it('is null when every set time fits', () => {
    expect(noticedTransport(morning('07:30', '07:45'), MON)).toBeNull()
    expect(noticedTransport(morning(null, null), MON)).toBeNull()
  })

  it('is the one time that does not fit', () => {
    expect(noticedTransport(morning('07:20', '07:45'), MON)).toBe('walk')
    expect(noticedTransport(morning('07:45', '07:20'), MON)).toBe('drive')
  })

  it('is the earlier one when neither fits', () => {
    expect(noticedTransport(morning('07:25', '07:20'), MON)).toBe('drive')
    expect(noticedTransport(morning('07:10', '07:20'), MON)).toBe('walk')
  })

  it('is one of them, not both, when the two times are the same', () => {
    expect(noticedTransport(morning('07:20', '07:20'), MON)).toBe('walk')
  })
})
