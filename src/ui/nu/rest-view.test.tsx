import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { aPerson, aPersonData, at, type DayName } from '@/test/builders'
import { follows, restoreEnvironment, startApp } from '@/test/render-app'

afterEach(restoreEnvironment)

describe('rest view (8)', () => {
  it('shows the rest view when no window is open', () => {
    const data = aPersonData().withEndTime('morning', 'mon', '07:30').build()

    startApp({ now: at('mon', '12:00'), data })

    expect(screen.getByRole('main')).toBeInTheDocument()
    expect(screen.getByText('Ingen rutin just nu 🌿')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Nu' })).not.toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /kvar/ })).not.toBeInTheDocument()
  })

  it('shows the rest view for a routine that has an end time but no steps', () => {
    const data = aPersonData()
      .withEndTime('morning', 'mon', '07:30')
      .withSteps('morning', [])
      .build()

    startApp({ now: at('mon', '07:07'), data })

    expect(screen.getByText('Ingen rutin just nu 🌿')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Nu' })).not.toBeInTheDocument()
  })

  it('offers the settings gear button', () => {
    startApp({ now: at('mon', '12:00') })

    expect(screen.getByRole('button', { name: 'Inställningar' })).toBeInTheDocument()
  })
})

describe('greeting by time of day with the name (54)', () => {
  const cases: { time: string; day: DayName; greeting: string }[] = [
    { day: 'mon', time: '05:00', greeting: 'God morgon, Alex 🌞' },
    { day: 'mon', time: '09:59', greeting: 'God morgon, Alex 🌞' },
    { day: 'mon', time: '10:00', greeting: 'Hej, Alex 🌿' },
    { day: 'mon', time: '17:59', greeting: 'Hej, Alex 🌿' },
    { day: 'mon', time: '18:00', greeting: 'God kväll, Alex 🌙' },
    { day: 'mon', time: '21:59', greeting: 'God kväll, Alex 🌙' },
    { day: 'mon', time: '22:00', greeting: 'God natt, Alex 🌙' },
    { day: 'mon', time: '04:59', greeting: 'God natt, Alex 🌙' },
  ]

  it.each(cases)('greets "$greeting" at $time', (c) => {
    startApp({ now: at(c.day, c.time) })

    expect(screen.getByRole('heading', { level: 1, name: c.greeting })).toBeInTheDocument()
  })
})

describe('greeting with another name (54)', () => {
  it('greets the current person by their own name', () => {
    const sam = aPerson().withId('person-2').withName('Sam').withAvatar('bear').build()

    startApp({
      now: at('mon', '12:00'),
      people: [{ person: sam, data: aPersonData().build() }],
    })

    expect(screen.getByRole('heading', { level: 1, name: 'Hej, Sam 🌿' })).toBeInTheDocument()
  })
})

describe('person row in the rest view (13, 14)', () => {
  it("shows the current person's avatar and name before the greeting", () => {
    startApp({ now: at('mon', '12:00') })

    const heading = screen.getByRole('heading', { level: 1 })
    expect(follows(screen.getByText('🦊'), heading)).toBe(true)
    expect(follows(screen.getByText('Alex', { exact: true }), heading)).toBe(true)
  })

  it('keeps the settings gear in the row, after the name', () => {
    startApp({ now: at('mon', '12:00') })

    const gear = screen.getByRole('button', { name: 'Inställningar' })
    expect(follows(screen.getByText('Alex', { exact: true }), gear)).toBe(true)
  })

  it('shows 🙂 for a person whose avatar id the app does not know', () => {
    const odd = aPerson().withAvatar('dragon').build()

    startApp({ now: at('mon', '12:00'), people: [{ person: odd, data: aPersonData().build() }] })

    expect(screen.getByText('🙂')).toBeInTheDocument()
  })
})

describe('next routine (55)', () => {
  it('names a routine that starts later today', () => {
    const data = aPersonData().withEndTime('evening', 'mon', '20:30').build()

    startApp({ now: at('mon', '12:00'), data })

    expect(screen.getByText('Nästa: Kväll 19:00')).toBeInTheDocument()
  })

  it('names the afternoon routine by its 13:00 window start', () => {
    const data = aPersonData().withEndTime('afternoon', 'mon', '17:00').build()

    startApp({ now: at('mon', '10:00'), data })

    expect(screen.getByText('Nästa: Eftermiddag 13:00')).toBeInTheDocument()
  })

  it('says "imorgon" for a routine that starts tomorrow', () => {
    const data = aPersonData().withEndTime('morning', 'tue', '07:30').build()

    startApp({ now: at('mon', '12:00'), data })

    expect(screen.getByText('Nästa: Morgon imorgon 05:00')).toBeInTheDocument()
  })

  it('uses the lowercase weekday for a later day', () => {
    const data = aPersonData().withEndTime('evening', 'sun', '20:30').build()

    startApp({ now: at('mon', '12:00'), data })

    expect(screen.getByText('Nästa: Kväll söndag 19:00')).toBeInTheDocument()
  })

  it('searches as far as the same weekday next week', () => {
    const data = aPersonData().withEndTime('morning', 'mon', '07:30').build()

    startApp({ now: at('mon', '12:00'), data })

    expect(screen.getByText('Nästa: Morgon måndag 05:00')).toBeInTheDocument()
  })

  it('skips a routine without steps', () => {
    const data = aPersonData()
      .withEndTime('morning', 'tue', '07:30')
      .withSteps('morning', [])
      .withEndTime('evening', 'tue', '20:30')
      .build()

    startApp({ now: at('mon', '12:00'), data })

    expect(screen.getByText('Nästa: Kväll imorgon 19:00')).toBeInTheDocument()
  })

  it('leaves the line out when no routine occurs on any day', () => {
    startApp({ now: at('mon', '12:00'), data: aPersonData().build() })

    expect(screen.getByText('Ingen rutin just nu 🌿')).toBeInTheDocument()
    expect(screen.queryByText(/Nästa/)).not.toBeInTheDocument()
  })
})
