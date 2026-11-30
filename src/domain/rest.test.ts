import { describe, expect, it } from 'vitest'
import { aPersonData, at, steps, type DayName } from '@/test/builders'
import type { PersonData } from './model'
import { greeting, nextOccurrence, nextRoutineText } from './rest'

function nextText(data: PersonData, now: Date): string {
  const next = nextOccurrence(data, now)
  if (!next) throw new Error('expected a next occurrence')
  return nextRoutineText(next, now)
}

describe('greeting (criterion 54)', () => {
  it.each<[DayName, string, string]>([
    ['mon', '04:59', 'God natt, Alex 🌙'],
    ['mon', '05:00', 'God morgon, Alex 🌞'],
    ['mon', '09:59', 'God morgon, Alex 🌞'],
    ['mon', '10:00', 'Hej, Alex 🌿'],
    ['mon', '17:59', 'Hej, Alex 🌿'],
    ['mon', '18:00', 'God kväll, Alex 🌙'],
    ['mon', '21:59', 'God kväll, Alex 🌙'],
    ['mon', '22:00', 'God natt, Alex 🌙'],
    ['mon', '00:00', 'God natt, Alex 🌙'],
  ])('greets at %s %s with "%s"', (day, time, expected) => {
    expect(greeting(at(day, time), 'Alex')).toBe(expected)
  })

  it('puts the given name in the greeting', () => {
    expect(greeting(at('mon', '12:00'), 'Sam')).toBe('Hej, Sam 🌿')
  })
})

describe('nextOccurrence and nextRoutineText (criterion 55)', () => {
  it('names a routine later today without a day word', () => {
    const data = aPersonData().withEndTime('evening', 'mon', '20:30').build()
    expect(nextText(data, at('mon', '12:00'))).toBe('Nästa: Kväll 19:00')
  })

  it('says "imorgon" for a routine tomorrow', () => {
    const data = aPersonData().withEndTime('morning', 'tue', '07:30').build()
    expect(nextText(data, at('mon', '22:00'))).toBe('Nästa: Morgon imorgon 05:00')
  })

  it('uses the lowercase weekday for a later day', () => {
    const data = aPersonData().withEndTime('evening', 'sun', '20:30').build()
    expect(nextText(data, at('mon', '12:00'))).toBe('Nästa: Kväll söndag 19:00')
  })

  it('picks the earliest window start after now', () => {
    const data = aPersonData()
      .withEndTime('morning', 'mon', '07:30')
      .withEndTime('afternoon', 'mon', '17:00')
      .withEndTime('evening', 'mon', '20:30')
      .build()
    const next = nextOccurrence(data, at('mon', '04:00'))
    expect(next?.kind).toBe('morning')
    expect(nextText(data, at('mon', '04:00'))).toBe('Nästa: Morgon 05:00')
  })

  it('moves to the next routine once an earlier window has started', () => {
    const data = aPersonData()
      .withEndTime('morning', 'mon', '07:30')
      .withEndTime('afternoon', 'mon', '17:00')
      .build()
    expect(nextOccurrence(data, at('mon', '09:00'))?.kind).toBe('afternoon')
  })

  it('does not call a window that is open now the next one', () => {
    const data = aPersonData().withEndTime('evening', 'mon', '20:30').build()
    const next = nextOccurrence(data, at('mon', '19:30'))
    expect(next?.startDay).toEqual(new Date(2026, 10, 30))
  })

  it('does not call a window starting exactly now the next one', () => {
    const data = aPersonData().withEndTime('evening', 'mon', '20:30').build()
    const next = nextOccurrence(data, at('mon', '19:00'))
    expect(next?.startDay).toEqual(new Date(2026, 10, 30))
  })

  it('searches as far as the same weekday next week', () => {
    const data = aPersonData().withEndTime('evening', 'mon', '20:30').build()
    expect(nextText(data, at('mon', '22:00'))).toBe('Nästa: Kväll måndag 19:00')
  })

  it('skips routines without steps', () => {
    const data = aPersonData()
      .withEndTime('afternoon', 'mon', '17:00')
      .withSteps('afternoon', [])
      .withEndTime('evening', 'mon', '20:30')
      .withSteps('evening', steps(2))
      .build()
    expect(nextText(data, at('mon', '12:00'))).toBe('Nästa: Kväll 19:00')
  })

  it('skips days without an end time', () => {
    const data = aPersonData().withEndTime('evening', 'wed', '20:30').build()
    expect(nextText(data, at('mon', '12:00'))).toBe('Nästa: Kväll onsdag 19:00')
  })

  it('finds nothing when no routine occurs on any day', () => {
    expect(nextOccurrence(aPersonData().build(), at('mon', '12:00'))).toBeNull()
  })

  it('finds nothing when the only routines have no steps', () => {
    const data = aPersonData()
      .withEndTime('evening', 'all', '20:30')
      .withSteps('evening', [])
      .build()
    expect(nextOccurrence(data, at('mon', '12:00'))).toBeNull()
  })
})
