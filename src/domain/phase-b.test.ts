import { describe, expect, it } from 'vitest'
import { aPersonData, aSession, aStep, at, sessionKey, weekday } from '@/test/builders'
import { decideChime, FIVE_MIN_ID } from './chimes'
import { activeDaysText, NU_MOVE_ON_TEXT, NU_SHORT_MARK } from './copy'
import { setDefaultTransport, setMorningTime, toggleStepDay } from './edit'
import type { MorningDay, Step } from './model'
import { nuTimeText, plannedStarts } from './plan'
import { nextOccurrence } from './rest'
import { screenState } from './screen'
import { pruneSession, withTransport } from './session'
import { todaysSteps } from './today'
import { morningEnd } from './transport'
import { activeOccurrence, occurrenceOn, sessionIsStale } from './windows'

const texts = (list: Step[]) => list.map((step) => step.text)

describe('weekdays per step (5)', () => {
  const data = aPersonData()
    .withEndTime('morning', 'all', '07:30')
    .withSteps('morning', [
      aStep().withText('Bara måndag').onDays('mon').build(),
      aStep().withText('Varje dag').build(),
      aStep().withText('Bara tisdag').onDays('tue').build(),
    ])
    .build()

  it("lists the steps that are active on the weekday, in stored order, as today's steps", () => {
    expect(texts(todaysSteps(data, 'morning', weekday('mon')))).toEqual([
      'Bara måndag',
      'Varje dag',
    ])
    expect(texts(todaysSteps(data, 'morning', weekday('tue')))).toEqual([
      'Varje dag',
      'Bara tisdag',
    ])
  })

  it("shows only today's steps on the screen", () => {
    const screen = screenState(data, null, at('mon', '07:00'), 'Alex')

    expect(screen.view).toBe('active')
    expect(screen.view === 'active' && texts(screen.steps.map((entry) => entry.step))).toEqual([
      'Bara måndag',
      'Varje dag',
    ])
  })

  it('does not occur on a day when none of its steps is active', () => {
    const mondayOnly = aPersonData()
      .withEndTime('morning', 'all', '07:30')
      .withSteps('morning', [aStep().onDays('mon').build()])
      .build()

    expect(occurrenceOn(mondayOnly, 'morning', at('mon', '07:00'))).not.toBeNull()
    expect(occurrenceOn(mondayOnly, 'morning', at('tue', '07:00'))).toBeNull()
    expect(activeOccurrence(mondayOnly, at('tue', '07:00'))).toBeNull()
    expect(screenState(mondayOnly, null, at('tue', '07:00'), 'Alex').view).toBe('rest')
  })

  it('skips a day without active steps when looking for the next routine', () => {
    const mondayOnly = aPersonData()
      .withEndTime('morning', 'all', '07:30')
      .withSteps('morning', [aStep().onDays('mon').build()])
      .build()

    const next = nextOccurrence(mondayOnly, at('mon', '12:00'))

    // The next Monday, not Tuesday.
    expect(next?.sessionKey).toBe('2026-11-30:morning')
  })
})

describe('weekdays of an evening past midnight (5)', () => {
  const lateMonday = (days: Parameters<ReturnType<typeof aStep>['onDays']>) =>
    aPersonData()
      .withEndTime('evening', 'mon', '23:45')
      .withSteps('evening', [
        aStep()
          .withText('Läs')
          .onDays(...days)
          .build(),
      ])
      .build()

  it('uses the weekday the evening started on after midnight', () => {
    const screen = screenState(lateMonday(['mon']), null, at('tue', '00:30'), 'Alex')

    expect(screen.view).toBe('timeUp')
    expect(screen.view === 'timeUp' && texts(screen.steps.map((entry) => entry.step))).toEqual([
      'Läs',
    ])
  })

  it('does not open the evening after midnight for a step active only on the next day', () => {
    expect(screenState(lateMonday(['tue']), null, at('tue', '00:30'), 'Alex').view).toBe('rest')
  })
})

describe('weekday editing (81, 82)', () => {
  const data = aPersonData()
    .withSteps('morning', [aStep().withId('s').build()])
    .build()
  const daysOf = (value: ReturnType<typeof toggleStepDay>) =>
    value.ok ? value.value.morning.steps[0]?.days : null

  it('turns one weekday off and on again without touching the others', () => {
    const off = toggleStepDay(data, 'morning', 's', weekday('tue'))
    expect(daysOf(off)).toEqual([true, false, true, true, true, true, true])

    const on = off.ok ? toggleStepDay(off.value, 'morning', 's', weekday('tue')) : off
    expect(daysOf(on)).toEqual([true, true, true, true, true, true, true])
  })

  it('refuses to turn the last active weekday off', () => {
    const onlyMonday = aPersonData()
      .withSteps('morning', [aStep().withId('s').onDays('mon').build()])
      .build()

    expect(toggleStepDay(onlyMonday, 'morning', 's', weekday('mon'))).toEqual({
      ok: false,
      message: 'Välj minst en dag',
    })
  })

  it('never mutates its input', () => {
    const before = structuredClone(data)
    toggleStepDay(data, 'morning', 's', weekday('tue'))
    expect(data).toEqual(before)
  })

  it('describes the active days as "Alla dagar" or as a list of short names', () => {
    expect(activeDaysText([true, true, true, true, true, true, true])).toBe('Alla dagar')
    expect(activeDaysText([true, true, false, false, false, false, false])).toBe('mån, tis')
    expect(activeDaysText([false, false, false, false, false, true, true])).toBe('lör, sön')
  })
})

describe('morning end time and transport (36, 38)', () => {
  const day = (
    walk: string | null,
    drive: string | null,
    standard: 'walk' | 'drive',
  ): MorningDay => ({
    wake: null,
    walk,
    drive,
    defaultTransport: standard,
  })

  it('has no end time when both times are empty', () => {
    expect(morningEnd(day(null, null, 'walk'))).toBeNull()
  })

  it("uses the default transport's time when both are set, with a choice", () => {
    expect(morningEnd(day('07:30', '07:45', 'walk'))).toEqual({
      endTime: '07:30',
      transport: 'walk',
      canSwitch: true,
    })
    expect(morningEnd(day('07:30', '07:45', 'drive'))).toEqual({
      endTime: '07:45',
      transport: 'drive',
      canSwitch: true,
    })
  })

  it('lets an override win over the default transport', () => {
    expect(morningEnd(day('07:30', '07:45', 'walk'), 'drive')).toEqual({
      endTime: '07:45',
      transport: 'drive',
      canSwitch: true,
    })
  })

  it('uses the only time that is set whatever the default says, without a choice', () => {
    expect(morningEnd(day(null, '07:45', 'walk'))).toEqual({
      endTime: '07:45',
      transport: 'drive',
      canSwitch: false,
    })
    expect(morningEnd(day('07:30', null, 'drive'))).toEqual({
      endTime: '07:30',
      transport: 'walk',
      canSwitch: false,
    })
  })

  it('ignores an override that points to an emptied time', () => {
    expect(morningEnd(day('07:30', null, 'walk'), 'drive')).toEqual({
      endTime: '07:30',
      transport: 'walk',
      canSwitch: false,
    })
  })
})

describe('transport in the occurrence and on the screen (36, 37, 39)', () => {
  const data = aPersonData()
    .withEndTime('morning', 'mon', '07:30')
    .withDrive('mon', '07:45')
    .build()
  const key = sessionKey('mon', 'morning')
  const override = aSession(key, [], { transportOverride: 'drive' })

  it('follows the default transport without a session', () => {
    const occurrence = activeOccurrence(data, at('mon', '07:00'))

    expect(occurrence?.end).toEqual(at('mon', '07:30'))
    expect(occurrence?.close).toEqual(at('mon', '08:30'))
    expect(occurrence?.transport).toBe('walk')
  })

  it("moves the end time and the window's close with the session's override", () => {
    const occurrence = activeOccurrence(data, at('mon', '07:00'), override)

    expect(occurrence?.end).toEqual(at('mon', '07:45'))
    expect(occurrence?.close).toEqual(at('mon', '08:45'))
    expect(occurrence?.transport).toBe('drive')
    expect(occurrence?.sessionKey).toBe(key)
  })

  it('ignores the override of a session that belongs to another occurrence', () => {
    const old = aSession('2026-11-16:morning', [], { transportOverride: 'drive' })

    expect(activeOccurrence(data, at('mon', '07:00'), old)?.end).toEqual(at('mon', '07:30'))
  })

  it('has no transport for the afternoon and the evening', () => {
    const evening = aPersonData().withEndTime('evening', 'mon', '20:30').build()

    expect(activeOccurrence(evening, at('mon', '20:00'))?.transport).toBeNull()
  })

  it('stores the override in the session', () => {
    expect(withTransport(aSession(key, ['m1']), 'drive')).toEqual({
      ...aSession(key, ['m1']),
      transportOverride: 'drive',
    })
  })

  it('shows the transport and the end time that applies in the header', () => {
    const walking = screenState(data, null, at('mon', '07:00'), 'Alex')
    const driving = screenState(data, override, at('mon', '07:00'), 'Alex')

    expect(walking.view === 'active' && walking.header).toBe('Morgon · Iväg 07:30')
    expect(walking.view === 'active' && walking.transport).toEqual({
      text: '🚶 Du går',
      switchLabel: 'Du går. Byt till skjuts',
      other: 'drive',
    })
    expect(driving.view === 'active' && driving.header).toBe('Morgon · Iväg 07:45')
    expect(driving.view === 'active' && driving.transport).toEqual({
      text: '🚗 Skjuts',
      switchLabel: 'Skjuts. Byt till att gå',
      other: 'walk',
    })
  })

  it('shows the transport without a way to switch when only one time is set', () => {
    const onlyWalk = aPersonData().withEndTime('morning', 'mon', '07:30').build()
    const screen = screenState(onlyWalk, null, at('mon', '07:00'), 'Alex')

    expect(screen.view === 'active' && screen.transport).toEqual({
      text: '🚶 Du går',
      switchLabel: null,
      other: 'drive',
    })
  })

  it('has no transport on the screen in the evening', () => {
    const evening = aPersonData().withEndTime('evening', 'mon', '20:30').build()
    const screen = screenState(evening, null, at('mon', '20:00'), 'Alex')

    expect(screen.view === 'active' && screen.transport).toBeNull()
  })

  it('closes the window when the switch to the earlier time moves the close before now', () => {
    const drivingByDefault = aPersonData()
      .withEndTime('morning', 'mon', '07:30')
      .withDrive('mon', '07:45')
      .withDefaultTransport('mon', 'drive')
      .build()
    const now = at('mon', '08:35')
    const switched = aSession(key, [], { transportOverride: 'walk' })

    expect(activeOccurrence(drivingByDefault, now)).not.toBeNull()
    const occurrence = activeOccurrence(drivingByDefault, now, switched)
    expect(occurrence).toBeNull()
    expect(screenState(drivingByDefault, switched, now, 'Alex').view).toBe('rest')
    // Kept until the default (driving) window closes too, or the routine would reopen.
    expect(sessionIsStale(drivingByDefault, switched, now)).toBe(false)
  })
})

describe('when a session is stale with a transport override (39)', () => {
  const data = aPersonData()
    .withEndTime('morning', 'mon', '07:30')
    .withDrive('mon', '07:45')
    .build()
  const key = sessionKey('mon', 'morning')

  it('keeps a session whose override closed the window while the default window is open', () => {
    const drivingByDefault = aPersonData()
      .withEndTime('morning', 'mon', '07:30')
      .withDrive('mon', '07:45')
      .withDefaultTransport('mon', 'drive')
      .build()
    const switched = aSession(key, [], { transportOverride: 'walk' })

    // Walking closes 08:30, the default (driving) 08:45: dropping the session at 08:35 would
    // reopen the routine.
    expect(sessionIsStale(drivingByDefault, switched, at('mon', '08:35'))).toBe(false)
    expect(sessionIsStale(drivingByDefault, switched, at('mon', '08:45'))).toBe(true)
  })

  it('keeps a session whose override holds the window open past the default close', () => {
    const switched = aSession(key, [], { transportOverride: 'drive' })

    expect(sessionIsStale(data, switched, at('mon', '08:35'))).toBe(false)
    expect(sessionIsStale(data, switched, at('mon', '08:45'))).toBe(true)
  })

  it('is stale for another occurrence and never for no session', () => {
    expect(sessionIsStale(data, aSession('2026-11-16:morning'), at('mon', '07:00'))).toBe(true)
    expect(sessionIsStale(data, null, at('mon', '07:00'))).toBe(false)
  })
})

describe('morning times in editing (87)', () => {
  const data = aPersonData().withEndTime('morning', 'mon', '07:30').build()

  it('sets and clears each transport time of one weekday', () => {
    const withDrive = setMorningTime(data, weekday('mon'), 'drive', '07:45')
    expect(withDrive.morning.days[0]).toEqual({
      wake: null,
      walk: '07:30',
      drive: '07:45',
      defaultTransport: 'walk',
    })
    expect(withDrive.morning.days[1]).toEqual(data.morning.days[1])

    const withoutWalk = setMorningTime(withDrive, weekday('mon'), 'walk', null)
    expect(withoutWalk.morning.days[0]?.walk).toBeNull()
    expect(withoutWalk.morning.days[0]?.drive).toBe('07:45')
  })

  it('sets the default transport of one weekday', () => {
    const next = setDefaultTransport(data, weekday('tue'), 'drive')

    expect(next.morning.days[1]?.defaultTransport).toBe('drive')
    expect(next.morning.days[0]?.defaultTransport).toBe('walk')
    expect(data.morning.days[1]?.defaultTransport).toBe('walk')
  })
})

describe('planned starts and the Nu card text (35)', () => {
  const list = [
    aStep().withId('a').withMinutes(5).build(),
    aStep().withId('b').withMinutes(15).build(),
    aStep().withId('c').withMinutes(10).build(),
  ]
  const end = at('mon', '07:30')

  it('counts backwards from the end time: the step and every later step', () => {
    expect(plannedStarts(list, end)).toEqual([
      at('mon', '07:00'),
      at('mon', '07:05'),
      at('mon', '07:20'),
    ])
  })

  // Step a (5 min) with b and c (25 min) unchecked after it: a must be done by 07:05.
  const [first] = list
  const text = (clock: string, after = 25) =>
    first === undefined ? '' : nuTimeText(first, after, at('mon', clock), end)

  it('shows the minutes and the latest finish time: the end time minus the unchecked steps after', () => {
    expect(text('06:40')).toBe('5 min · klar senast 07:05')
  })

  it('keeps the same finish time as the clock moves on', () => {
    expect(text('06:50')).toBe(text('06:40'))
    expect(text('07:00')).toBe(text('06:40'))
  })

  it('moves the finish time later when a later step is checked off', () => {
    expect(text('06:40', 10)).toBe('5 min · klar senast 07:20')
  })

  it('gives the last unchecked step until the end time', () => {
    expect(text('07:25', 0)).toBe('5 min · klar senast 07:30')
  })

  it('marks a step with less time than it takes, and shows the minutes there are', () => {
    expect(text('07:02')).toBe(`${NU_SHORT_MARK} 3 min · klar senast 07:05`)
    expect(text('07:04')).toBe(`${NU_SHORT_MARK} 1 min · klar senast 07:05`)
    expect(text('07:28', 0)).toBe(`${NU_SHORT_MARK} 2 min · klar senast 07:30`)
  })

  it('counts from the minute on the clock, so the text does not change within that minute', () => {
    const laterInTheMinute = new Date(at('mon', '07:02').getTime() + 20_000)
    expect(first && nuTimeText(first, 25, laterInTheMinute, end)).toBe(text('07:02'))
  })

  it('shows no clock time once the latest finish time has come, only a calm nudge', () => {
    expect(text('07:05')).toBe(NU_MOVE_ON_TEXT)
    expect(text('07:20')).toBe(NU_MOVE_ON_TEXT)
    expect(NU_MOVE_ON_TEXT).not.toMatch(/\d/)
  })

  it('shows only the minutes from the end time on', () => {
    expect(text('07:30')).toBe('5 min')
    expect(text('07:40', 0)).toBe('5 min')
  })

  it('puts the text on the screen, counting only the unchecked steps after the current one', () => {
    // "Klä på dig" m1 5 min, "Ät frukost" m2 15 min.
    const data = aPersonData().withEndTime('morning', 'mon', '07:30').build()
    const nuTime = (clock: string, checked: string[] = []) => {
      const session = aSession(sessionKey('mon', 'morning'), checked)
      const view = screenState(data, session, at('mon', clock), 'Alex')
      return view.view === 'active' || view.view === 'timeUp' ? view.nuTime : null
    }

    expect(nuTime('07:07')).toBe('5 min · klar senast 07:15')
    expect(nuTime('07:12')).toBe(`${NU_SHORT_MARK} 3 min · klar senast 07:15`)
    expect(nuTime('07:16')).toBe(NU_MOVE_ON_TEXT)
    expect(nuTime('07:16', ['m2'])).toBe('5 min · klar senast 07:30')
    expect(nuTime('07:40')).toBe('5 min')
  })
})

describe('chime decision (62–66)', () => {
  // Planned starts with the end time 07:30: a 07:10, b 07:15.
  const list = [
    aStep().withId('a').withMinutes(5).build(),
    aStep().withId('b').withMinutes(15).build(),
  ]
  const end = at('mon', '07:30')
  const decide = (time: string, checked: string[] = [], chimed: string[] = []) =>
    decideChime({ steps: list, checked, chimed, end, now: at('mon', time) })

  it('plays nothing before the first planned start', () => {
    expect(decide('07:09')).toEqual({ play: null, chimed: [] })
  })

  it('plays the step chime when a planned start is reached and records the step', () => {
    expect(decide('07:10')).toEqual({ play: 'step', chimed: ['a'] })
  })

  it('plays one step chime for several steps that are due and records all of them', () => {
    expect(decide('07:16')).toEqual({ play: 'step', chimed: ['a', 'b'] })
  })

  it('does not chime for a step that is checked, and does not record it', () => {
    expect(decide('07:16', ['a'])).toEqual({ play: 'step', chimed: ['b'] })
  })

  it('never chimes twice for a step, also after it was unchecked', () => {
    expect(decide('07:16', [], ['a', 'b'])).toEqual({ play: null, chimed: ['a', 'b'] })
  })

  it('plays the five-minute chime from five minutes before the end time', () => {
    expect(decide('07:24', [], ['a', 'b'])).toEqual({ play: null, chimed: ['a', 'b'] })
    expect(decide('07:25', [], ['a', 'b'])).toEqual({
      play: 'five-min',
      chimed: ['a', 'b', FIVE_MIN_ID],
    })
  })

  it('plays the five-minute chime only once', () => {
    const chimed = ['a', 'b', FIVE_MIN_ID]
    expect(decide('07:27', [], chimed)).toEqual({ play: null, chimed })
  })

  it('plays only the five-minute chime when both apply, and records both', () => {
    expect(decide('07:26')).toEqual({ play: 'five-min', chimed: ['a', 'b', FIVE_MIN_ID] })
  })

  it('plays nothing when every step is checked', () => {
    expect(decide('07:26', ['a', 'b'])).toEqual({ play: null, chimed: [] })
  })

  it('plays nothing at or after the end time', () => {
    expect(decide('07:30')).toEqual({ play: null, chimed: [] })
    expect(decide('07:45')).toEqual({ play: null, chimed: [] })
  })

  it('does not chime again for recorded steps after a transport switch moved the end time', () => {
    const later = decideChime({
      steps: list,
      checked: [],
      chimed: ['a', 'b'],
      end: at('mon', '07:45'),
      now: at('mon', '07:26'),
    })

    expect(later).toEqual({ play: null, chimed: ['a', 'b'] })
  })
})

describe('pruning the session', () => {
  it('keeps one entry per id, so a tampered list cannot grow past the schema limit', () => {
    const session = {
      key: sessionKey('mon', 'morning'),
      checked: ['m1', 'm1'],
      chimed: [FIVE_MIN_ID, 'm2', FIVE_MIN_ID, 'm2'],
      extraSteps: [],
    }

    expect(pruneSession(session, ['m1', 'm2'])).toEqual({
      key: session.key,
      checked: ['m1'],
      chimed: [FIVE_MIN_ID, 'm2'],
      extraSteps: [],
    })
  })

  it('drops check-offs and chimes of steps that no longer exist, but keeps "five-min"', () => {
    const session = {
      key: sessionKey('mon', 'morning'),
      checked: ['m1', 'gone'],
      chimed: ['gone', 'm2', FIVE_MIN_ID],
      extraSteps: [],
      transportOverride: 'drive' as const,
    }

    expect(pruneSession(session, ['m1', 'm2'])).toEqual({
      key: session.key,
      checked: ['m1'],
      chimed: ['m2', FIVE_MIN_ID],
      extraSteps: [],
      transportOverride: 'drive',
    })
  })
})
