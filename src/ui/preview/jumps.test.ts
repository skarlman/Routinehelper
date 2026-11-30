import { describe, expect, it } from 'vitest'
import { aPersonData, at, weekday } from '@/test/builders'
import { jumpTarget, momentInWeek } from './jumps'

describe('momentInWeek (criterion 130)', () => {
  it('puts a Monday on the Monday of the week of a Wednesday', () => {
    expect(momentInWeek(at('wed', '12:00'), weekday('mon'), '07:00')).toEqual(at('mon', '07:00'))
  })

  it('puts a Sunday on the Sunday of the week of a Wednesday', () => {
    expect(momentInWeek(at('wed', '12:00'), weekday('sun'), '21:15')).toEqual(at('sun', '21:15'))
  })

  it('puts a Monday six days before a Sunday, because the week runs Monday to Sunday', () => {
    expect(momentInWeek(at('sun', '12:00'), weekday('mon'), '07:00')).toEqual(at('mon', '07:00'))
  })

  it('keeps the same day for the weekday of realNow', () => {
    expect(momentInWeek(at('mon', '12:00'), weekday('mon'), '23:59')).toEqual(at('mon', '23:59'))
  })

  it('ignores the time of day of realNow', () => {
    expect(momentInWeek(at('thu', '23:59'), weekday('fri'), '00:00')).toEqual(at('fri', '00:00'))
  })
})

describe('jumpTarget for a routine (criterion 131)', () => {
  it('moves to 30 minutes before the morning end time', () => {
    const data = aPersonData().withEndTime('morning', 'mon', '07:30').build()
    expect(jumpTarget(data, 'morning', at('mon', '04:00'))).toEqual(at('mon', '07:00'))
  })

  it('moves to 30 minutes before the afternoon end time', () => {
    const data = aPersonData().withEndTime('afternoon', 'mon', '17:00').build()
    expect(jumpTarget(data, 'afternoon', at('mon', '04:00'))).toEqual(at('mon', '16:30'))
  })

  it('moves to 30 minutes before the evening end time', () => {
    const data = aPersonData().withEndTime('evening', 'mon', '20:30').build()
    expect(jumpTarget(data, 'evening', at('mon', '04:00'))).toEqual(at('mon', '20:00'))
  })

  it('uses today even when that moment is earlier than now', () => {
    const data = aPersonData().withEndTime('morning', 'mon', '07:30').build()
    expect(jumpTarget(data, 'morning', at('mon', '12:00'))).toEqual(at('mon', '07:00'))
  })

  it('uses the next day on which the routine occurs', () => {
    const data = aPersonData().withEndTime('evening', 'wed', '20:30').build()
    expect(jumpTarget(data, 'evening', at('mon', '12:00'))).toEqual(at('wed', '20:00'))
  })

  it('prefers today to a later day', () => {
    const data = aPersonData().withEndTime('evening', ['mon', 'wed'], '20:30').build()
    expect(jumpTarget(data, 'evening', at('mon', '22:00'))).toEqual(at('mon', '20:00'))
  })

  it('searches as far as the same weekday next week', () => {
    const data = aPersonData().withEndTime('evening', 'mon', '20:30').build()
    expect(jumpTarget(data, 'evening', at('tue', '12:00'))).toEqual(new Date(2026, 10, 30, 20, 0))
  })

  it('looks only at the requested routine', () => {
    const data = aPersonData()
      .withEndTime('morning', 'mon', '07:30')
      .withEndTime('evening', 'wed', '20:30')
      .build()
    expect(jumpTarget(data, 'evening', at('mon', '04:00'))).toEqual(at('wed', '20:00'))
  })

  it('is null when the routine has no end time on any day', () => {
    const data = aPersonData().withEndTime('morning', 'mon', '07:30').build()
    expect(jumpTarget(data, 'evening', at('mon', '12:00'))).toBeNull()
  })

  it('is null when the routine has no steps', () => {
    const data = aPersonData()
      .withEndTime('evening', 'all', '20:30')
      .withSteps('evening', [])
      .build()
    expect(jumpTarget(data, 'evening', at('mon', '12:00'))).toBeNull()
  })
})

describe('jumpTarget for rest (criterion 131)', () => {
  it('moves to 03:00 on the day of now', () => {
    expect(jumpTarget(aPersonData().build(), 'rest', at('wed', '15:00'))).toEqual(
      at('wed', '03:00'),
    )
  })

  it('moves to 03:00 of the same day late in the evening', () => {
    expect(jumpTarget(aPersonData().build(), 'rest', at('wed', '23:59'))).toEqual(
      at('wed', '03:00'),
    )
  })
})
