import { describe, expect, it } from 'vitest'
import { aPersonData, at, sessionKey, steps, weekday, type DayName } from '@/test/builders'
import type { RoutineKind } from './model'
import { OVERHANG_MIN, activeOccurrence, endTimeOn, occurrenceOn } from './windows'

function activeKind(
  data: ReturnType<ReturnType<typeof aPersonData>['build']>,
  day: DayName,
  time: string,
) {
  return activeOccurrence(data, at(day, time))?.kind ?? null
}

describe('window constants', () => {
  it('keeps the overhang of morning and evening at 60 minutes', () => {
    expect(OVERHANG_MIN).toBe(60)
  })
})

describe('morning window (criterion 1)', () => {
  const data = aPersonData().withEndTime('morning', 'mon', '07:30').build()

  it.each([
    ['05:00', 'morning'],
    ['07:30', 'morning'],
    ['08:29', 'morning'],
    ['04:59', null],
    ['08:30', null],
  ])('at Monday %s the active routine is %s', (time, expected) => {
    expect(activeKind(data, 'mon', time)).toBe(expected)
  })
})

describe('afternoon window (criterion 2)', () => {
  const data = aPersonData().withEndTime('afternoon', 'mon', '17:00').build()

  it.each([
    ['12:59', null],
    ['13:00', 'afternoon'],
    ['17:30', 'afternoon'],
    ['18:59', 'afternoon'],
    ['19:00', null],
  ])('at Monday %s the active routine is %s', (time, expected) => {
    expect(activeKind(data, 'mon', time)).toBe(expected)
  })

  it('stays open until 19:00 whatever the end time is', () => {
    const early = aPersonData().withEndTime('afternoon', 'mon', '13:30').build()
    expect(activeKind(early, 'mon', '18:59')).toBe('afternoon')
  })
})

describe('evening window (criterion 3)', () => {
  const data = aPersonData().withEndTime('evening', 'mon', '20:30').build()

  it.each([
    ['18:59', null],
    ['19:00', 'evening'],
    ['20:30', 'evening'],
    ['21:29', 'evening'],
    ['21:30', null],
  ])('at Monday %s the active routine is %s', (time, expected) => {
    expect(activeKind(data, 'mon', time)).toBe(expected)
  })
})

describe('routines that do not occur (criterion 4)', () => {
  it.each<RoutineKind>(['morning', 'afternoon', 'evening'])(
    'the %s routine without an end time is never shown that day',
    (kind) => {
      const data = aPersonData().build()
      expect(occurrenceOn(data, kind, at('mon', '12:00'))).toBeNull()
      expect(activeOccurrence(data, at('mon', '06:00'))).toBeNull()
      expect(activeOccurrence(data, at('mon', '14:00'))).toBeNull()
      expect(activeOccurrence(data, at('mon', '20:00'))).toBeNull()
    },
  )

  it('a routine with an end time only on other weekdays is not shown today', () => {
    const data = aPersonData().withEndTime('morning', 'tue', '07:30').build()
    expect(occurrenceOn(data, 'morning', at('mon', '12:00'))).toBeNull()
    expect(activeKind(data, 'mon', '07:00')).toBeNull()
  })

  it.each<[RoutineKind, string]>([
    ['morning', '07:30'],
    ['afternoon', '17:00'],
    ['evening', '20:30'],
  ])('the %s routine without steps does not occur', (kind, time) => {
    const data = aPersonData().withEndTime(kind, 'mon', time).withSteps(kind, []).build()
    expect(occurrenceOn(data, kind, at('mon', '12:00'))).toBeNull()
  })

  it('a routine without steps is never the active occurrence', () => {
    const data = aPersonData()
      .withEndTime('morning', 'mon', '07:30')
      .withSteps('morning', [])
      .build()
    expect(activeOccurrence(data, at('mon', '07:00'))).toBeNull()
  })
})

describe('overlapping windows (criterion 6)', () => {
  it('shows the afternoon when a late morning window is still open at 13:10', () => {
    const data = aPersonData()
      .withEndTime('morning', 'mon', '12:30')
      .withEndTime('afternoon', 'mon', '17:00')
      .build()
    expect(activeKind(data, 'mon', '13:10')).toBe('afternoon')
  })

  it('shows the morning before the afternoon window has started', () => {
    const data = aPersonData()
      .withEndTime('morning', 'mon', '12:30')
      .withEndTime('afternoon', 'mon', '17:00')
      .build()
    expect(activeKind(data, 'mon', '12:59')).toBe('morning')
  })

  it('shows the evening from 19:00 even though the afternoon window ends there', () => {
    const data = aPersonData()
      .withEndTime('afternoon', 'mon', '17:00')
      .withEndTime('evening', 'mon', '20:30')
      .build()
    expect(activeKind(data, 'mon', '19:00')).toBe('evening')
  })
})

describe('evening past midnight (criterion 7)', () => {
  const data = aPersonData().withEndTime('evening', 'mon', '23:30').build()

  it("still shows Monday's evening at 00:15 on Tuesday", () => {
    const active = activeOccurrence(data, at('tue', '00:15'))
    expect(active?.kind).toBe('evening')
  })

  it("keys Monday's evening to Monday, so Monday's check-offs apply", () => {
    const active = activeOccurrence(data, at('tue', '00:15'))
    expect(active?.sessionKey).toBe(sessionKey('mon', 'evening'))
    expect(active?.startDay).toEqual(at('mon', '00:00'))
  })

  it('closes at 00:30 on Tuesday, 60 minutes after the end time', () => {
    expect(activeOccurrence(data, at('tue', '00:29'))?.kind).toBe('evening')
    expect(activeOccurrence(data, at('tue', '00:30'))).toBeNull()
  })
})

describe('endTimeOn', () => {
  it("reads the morning time of the day's default transport when both are set", () => {
    const data = aPersonData().withEndTime('morning', 'mon', '07:30').build()
    const monday = data.morning.days[weekday('mon')]
    if (!monday) throw new Error('builder must create seven morning days')
    monday.drive = '07:45'
    expect(endTimeOn(data, 'morning', weekday('mon'))).toBe('07:30')
    monday.defaultTransport = 'drive'
    expect(endTimeOn(data, 'morning', weekday('mon'))).toBe('07:45')
  })

  it('reads the only morning time that is set, and is null when neither is', () => {
    const data = aPersonData().build()
    const monday = data.morning.days[weekday('mon')]
    if (!monday) throw new Error('builder must create seven morning days')
    expect(endTimeOn(data, 'morning', weekday('mon'))).toBeNull()
    monday.drive = '07:45'
    expect(endTimeOn(data, 'morning', weekday('mon'))).toBe('07:45')
  })

  it('reads the afternoon and evening end times of the weekday', () => {
    const data = aPersonData()
      .withEndTime('afternoon', 'wed', '17:00')
      .withEndTime('evening', 'wed', '20:30')
      .build()
    expect(endTimeOn(data, 'afternoon', weekday('wed'))).toBe('17:00')
    expect(endTimeOn(data, 'evening', weekday('wed'))).toBe('20:30')
  })

  it('is null for a weekday without an end time', () => {
    const data = aPersonData().withEndTime('evening', 'wed', '20:30').build()
    expect(endTimeOn(data, 'evening', weekday('thu'))).toBeNull()
  })
})

describe('occurrence fields', () => {
  const data = aPersonData()
    .withEndTime('morning', 'mon', '07:30')
    .withEndTime('afternoon', 'mon', '17:00')
    .withEndTime('evening', 'mon', '20:30')
    .build()

  it('describes a morning occurrence: starts 05:00, closes 60 minutes after the end', () => {
    expect(occurrenceOn(data, 'morning', at('mon', '12:00'))).toEqual({
      kind: 'morning',
      startDay: at('mon', '00:00'),
      start: at('mon', '05:00'),
      end: at('mon', '07:30'),
      close: at('mon', '08:30'),
      sessionKey: sessionKey('mon', 'morning'),
      transport: 'walk',
      canSwitchTransport: false,
    })
  })

  it('describes an afternoon occurrence: starts 13:00, closes 19:00', () => {
    expect(occurrenceOn(data, 'afternoon', at('mon', '09:00'))).toEqual({
      kind: 'afternoon',
      startDay: at('mon', '00:00'),
      start: at('mon', '13:00'),
      end: at('mon', '17:00'),
      close: at('mon', '19:00'),
      sessionKey: sessionKey('mon', 'afternoon'),
      transport: null,
      canSwitchTransport: false,
    })
  })

  it('describes an evening occurrence: starts 19:00, closes 60 minutes after the end', () => {
    expect(occurrenceOn(data, 'evening', at('mon', '23:00'))).toEqual({
      kind: 'evening',
      startDay: at('mon', '00:00'),
      start: at('mon', '19:00'),
      end: at('mon', '20:30'),
      close: at('mon', '21:30'),
      sessionKey: sessionKey('mon', 'evening'),
      transport: null,
      canSwitchTransport: false,
    })
  })

  it('lets an evening close on the next calendar day', () => {
    const late = aPersonData().withEndTime('evening', 'mon', '23:30').build()
    expect(occurrenceOn(late, 'evening', at('mon', '12:00'))?.close).toEqual(at('tue', '00:30'))
  })

  it('uses the weekday of the given day', () => {
    const wednesday = aPersonData().withEndTime('evening', 'wed', '20:00').build()
    const occurrence = occurrenceOn(wednesday, 'evening', at('wed', '03:00'))
    expect(occurrence?.end).toEqual(at('wed', '20:00'))
    expect(occurrence?.sessionKey).toBe(sessionKey('wed', 'evening'))
  })

  it('occurs when the routine has steps and an end time', () => {
    const withSteps = aPersonData()
      .withEndTime('morning', 'mon', '07:30')
      .withSteps('morning', steps(3))
      .build()
    expect(occurrenceOn(withSteps, 'morning', at('mon', '12:00'))).not.toBeNull()
  })
})
