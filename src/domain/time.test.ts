import { describe, expect, it } from 'vitest'
import { at } from '@/test/builders'
import { addDays, atMinutes, dateKey, formatHHMM, parseHHMM, startOfDay, weekdayOf } from './time'

describe('parseHHMM', () => {
  it.each([
    ['00:00', 0],
    ['07:30', 450],
    ['12:05', 725],
    ['23:59', 1439],
  ])('reads "%s" as %i minutes after midnight', (value, minutes) => {
    expect(parseHHMM(value)).toBe(minutes)
  })

  it.each(['7:30', '24:00', '07:60', '', '0730', '07:3', '07:30:00', 'ab:cd', ' 07:30', '-1:00'])(
    'rejects "%s"',
    (value) => {
      expect(parseHHMM(value)).toBeNull()
    },
  )
})

describe('formatHHMM', () => {
  it('pads hours and minutes to two digits', () => {
    expect(formatHHMM(at('mon', '07:05'))).toBe('07:05')
  })

  it('formats midnight and the last minute of the day', () => {
    expect(formatHHMM(at('tue', '00:00'))).toBe('00:00')
    expect(formatHHMM(at('tue', '23:59'))).toBe('23:59')
  })

  it('ignores seconds', () => {
    expect(formatHHMM(new Date(2026, 10, 23, 7, 5, 59))).toBe('07:05')
  })
})

describe('weekdayOf', () => {
  it('numbers Monday as 0', () => {
    expect(weekdayOf(at('mon', '12:00'))).toBe(0)
  })

  it('numbers Sunday as 6', () => {
    expect(weekdayOf(at('sun', '12:00'))).toBe(6)
  })

  it('numbers the days in between in order', () => {
    expect(weekdayOf(at('wed', '12:00'))).toBe(2)
    expect(weekdayOf(at('sat', '12:00'))).toBe(5)
  })

  it('uses the local calendar day around midnight', () => {
    expect(weekdayOf(at('mon', '23:59'))).toBe(0)
    expect(weekdayOf(at('tue', '00:00'))).toBe(1)
  })
})

describe('dateKey', () => {
  it('formats the local calendar day as YYYY-MM-DD', () => {
    expect(dateKey(at('mon', '12:00'))).toBe('2026-11-23')
  })

  it('pads month and day', () => {
    expect(dateKey(new Date(2026, 0, 5, 12, 0))).toBe('2026-01-05')
  })

  it('stays on the same day late in the evening', () => {
    expect(dateKey(at('mon', '23:59'))).toBe('2026-11-23')
  })
})

describe('startOfDay', () => {
  it('returns local midnight of the same day', () => {
    expect(startOfDay(at('wed', '15:42'))).toEqual(new Date(2026, 10, 25, 0, 0, 0, 0))
  })

  it('does not change a moment that is already midnight', () => {
    expect(startOfDay(at('wed', '00:00'))).toEqual(at('wed', '00:00'))
  })

  it('does not mutate its input', () => {
    const moment = at('wed', '15:42')
    startOfDay(moment)
    expect(moment).toEqual(at('wed', '15:42'))
  })
})

describe('addDays', () => {
  it('moves forward by whole days and returns midnight', () => {
    expect(addDays(at('mon', '15:30'), 1)).toEqual(at('tue', '00:00'))
  })

  it('moves backward with a negative count', () => {
    expect(addDays(at('wed', '15:30'), -2)).toEqual(at('mon', '00:00'))
  })

  it('crosses a month boundary', () => {
    expect(addDays(new Date(2026, 10, 30, 12, 0), 1)).toEqual(new Date(2026, 11, 1, 0, 0))
  })

  it('lands on midnight of the next calendar day across a daylight saving change', () => {
    expect(addDays(new Date(2026, 9, 24, 15, 30), 1)).toEqual(new Date(2026, 9, 25, 0, 0))
    expect(addDays(new Date(2026, 9, 25, 15, 30), 1)).toEqual(new Date(2026, 9, 26, 0, 0))
    expect(addDays(new Date(2026, 2, 28, 15, 30), 1)).toEqual(new Date(2026, 2, 29, 0, 0))
  })

  it('does not mutate its input', () => {
    const day = at('mon', '15:30')
    addDays(day, 3)
    expect(day).toEqual(at('mon', '15:30'))
  })
})

describe('atMinutes', () => {
  it('gives the wall-clock time after midnight of the day', () => {
    expect(atMinutes(at('mon', '12:00'), 450)).toEqual(at('mon', '07:30'))
  })

  it('gives midnight for 0 minutes', () => {
    expect(atMinutes(at('mon', '12:00'), 0)).toEqual(at('mon', '00:00'))
  })

  it('rolls 1440 minutes into midnight of the next day', () => {
    expect(atMinutes(at('mon', '12:00'), 1440)).toEqual(at('tue', '00:00'))
  })

  it('rolls minutes above 1440 into the next day', () => {
    expect(atMinutes(at('mon', '12:00'), 1500)).toEqual(at('tue', '01:00'))
  })

  it('does not mutate its input', () => {
    const day = at('mon', '12:00')
    atMinutes(day, 450)
    expect(day).toEqual(at('mon', '12:00'))
  })
})
