import { describe, expect, it } from 'vitest'
import { aPersonData, aSession, at, sessionKey, steps } from '@/test/builders'
import { removeStep } from './edit'
import { screenState, type ScreenState } from './screen'

function asView<V extends ScreenState['view']>(
  state: ScreenState,
  view: V,
): Extract<ScreenState, { view: V }> {
  if (state.view !== view) throw new Error(`expected view ${view} but got ${state.view}`)
  return state as Extract<ScreenState, { view: V }>
}

const morningData = () => aPersonData().withEndTime('morning', 'mon', '07:30').build()
const morningKey = sessionKey('mon', 'morning')

describe('rest view (criteria 8, 54, 55)', () => {
  it('shows the rest view with greeting and next text when no window is open', () => {
    const data = aPersonData().withEndTime('evening', 'mon', '20:30').build()
    const state = asView(screenState(data, null, at('mon', '12:00'), 'Alex'), 'rest')
    expect(state.greeting).toBe('Hej, Alex 🌿')
    expect(state.next).toBe('Nästa: Kväll 19:00')
  })

  it('has no next text when no routine occurs on any day', () => {
    const state = asView(
      screenState(aPersonData().build(), null, at('mon', '12:00'), 'Alex'),
      'rest',
    )
    expect(state.next).toBeNull()
  })

  it('uses the greeting of the time of day', () => {
    const state = asView(
      screenState(aPersonData().build(), null, at('mon', '23:00'), 'Alex'),
      'rest',
    )
    expect(state.greeting).toBe('God natt, Alex 🌙')
  })
})

describe('rest view greeting with the name (54)', () => {
  it('carries the name it is given as the fourth argument', () => {
    const state = asView(
      screenState(aPersonData().build(), null, at('mon', '12:00'), 'Sam'),
      'rest',
    )
    expect(state.greeting).toBe('Hej, Sam 🌿')
  })
})

describe('active view', () => {
  it('shows the morning header with the end time in words', () => {
    const state = asView(screenState(morningData(), null, at('mon', '07:00'), 'Alex'), 'active')
    expect(state.header).toBe('Morgon · Iväg 07:30')
  })

  it('shows the afternoon header', () => {
    const data = aPersonData().withEndTime('afternoon', 'mon', '17:00').build()
    const state = asView(screenState(data, null, at('mon', '15:00'), 'Alex'), 'active')
    expect(state.header).toBe('Eftermiddag · Klart 17:00')
  })

  it('shows the evening header', () => {
    const data = aPersonData().withEndTime('evening', 'mon', '20:30').build()
    const state = asView(screenState(data, null, at('mon', '19:30'), 'Alex'), 'active')
    expect(state.header).toBe('Kväll · Släck 20:30')
  })

  it('carries the occurrence it is showing', () => {
    const state = asView(screenState(morningData(), null, at('mon', '07:00'), 'Alex'), 'active')
    expect(state.occurrence.sessionKey).toBe(morningKey)
  })

  it('makes the first step the current one when nothing is checked', () => {
    const state = asView(screenState(morningData(), null, at('mon', '07:00'), 'Alex'), 'active')
    expect(state.current.id).toBe('m1')
  })

  it('lists all steps in stored order with their checked flags', () => {
    const session = aSession(morningKey, ['m1'])
    const state = asView(screenState(morningData(), session, at('mon', '07:00'), 'Alex'), 'active')
    expect(state.steps.map((view) => [view.step.id, view.checked])).toEqual([
      ['m1', true],
      ['m2', false],
    ])
  })

  it('moves the current step to the next unchecked one when a step is checked', () => {
    const session = aSession(morningKey, ['m1'])
    const state = asView(screenState(morningData(), session, at('mon', '07:00'), 'Alex'), 'active')
    expect(state.current.id).toBe('m2')
  })

  it('reports the remaining minutes, disc fraction and text', () => {
    const state = asView(screenState(morningData(), null, at('mon', '07:00'), 'Alex'), 'active')
    expect(state.remaining).toEqual({ minutes: 30, fraction: 0.5, text: '30 min kvar' })
  })

  it('shows a full disc and hours and minutes above 60 minutes', () => {
    const data = aPersonData().withEndTime('afternoon', 'mon', '17:00').build()
    const state = asView(screenState(data, null, at('mon', '14:40'), 'Alex'), 'active')
    expect(state.remaining).toEqual({ minutes: 140, fraction: 1, text: '2 tim 20 min kvar' })
  })

  it('rounds the remaining time up to whole minutes', () => {
    const now = new Date(at('mon', '07:30').getTime() - (22 * 60 + 1) * 1000)
    const state = asView(screenState(morningData(), null, now, 'Alex'), 'active')
    expect(state.remaining.minutes).toBe(23)
    expect(state.remaining.text).toBe('23 min kvar')
  })

  it('keeps the evening window of the previous day with its own check-offs after midnight', () => {
    const data = aPersonData().withEndTime('evening', 'mon', '23:30').build()
    const session = aSession(sessionKey('mon', 'evening'), ['e1'])
    const state = asView(screenState(data, session, at('tue', '00:15'), 'Alex'), 'timeUp')
    expect(state.current.id).toBe('e2')
  })
})

describe('checking out of order (criterion 29)', () => {
  const data = () =>
    aPersonData().withEndTime('morning', 'mon', '07:30').withSteps('morning', steps(3)).build()

  it('keeps the first unchecked step as current when a later step is checked', () => {
    const session = aSession(morningKey, ['steg-2'])
    const state = asView(screenState(data(), session, at('mon', '07:00'), 'Alex'), 'active')
    expect(state.current.id).toBe('steg-1')
  })

  it('skips checked steps in the middle', () => {
    const session = aSession(morningKey, ['steg-1', 'steg-3'])
    const state = asView(screenState(data(), session, at('mon', '07:00'), 'Alex'), 'active')
    expect(state.current.id).toBe('steg-2')
  })

  it('keeps the stored order of the list whatever the check-off order is', () => {
    const session = aSession(morningKey, ['steg-3', 'steg-1'])
    const state = asView(screenState(data(), session, at('mon', '07:00'), 'Alex'), 'active')
    expect(state.steps.map((view) => view.step.id)).toEqual(['steg-1', 'steg-2', 'steg-3'])
  })
})

describe('time up (criterion 53)', () => {
  it('says "Dags att gå 🎒" at the morning end time and keeps current and steps', () => {
    const state = asView(screenState(morningData(), null, at('mon', '07:30'), 'Alex'), 'timeUp')
    expect(state.message).toBe('Dags att gå 🎒')
    expect(state.current.id).toBe('m1')
    expect(state.steps).toHaveLength(2)
  })

  it('keeps saying it after the end time', () => {
    const state = asView(screenState(morningData(), null, at('mon', '08:15'), 'Alex'), 'timeUp')
    expect(state.message).toBe('Dags att gå 🎒')
  })

  it('says "Snart kvällsdags 🌤️" for the afternoon', () => {
    const data = aPersonData().withEndTime('afternoon', 'mon', '17:00').build()
    const state = asView(screenState(data, null, at('mon', '17:00'), 'Alex'), 'timeUp')
    expect(state.message).toBe('Snart kvällsdags 🌤️')
  })

  it('says "Dags att sova 🌙" for the evening', () => {
    const data = aPersonData().withEndTime('evening', 'mon', '20:30').build()
    const state = asView(screenState(data, null, at('mon', '20:45'), 'Alex'), 'timeUp')
    expect(state.message).toBe('Dags att sova 🌙')
  })

  it('still lets checked steps move the current step', () => {
    const session = aSession(morningKey, ['m1'])
    const state = asView(screenState(morningData(), session, at('mon', '08:00'), 'Alex'), 'timeUp')
    expect(state.current.id).toBe('m2')
    expect(state.steps.map((view) => view.checked)).toEqual([true, false])
  })
})

describe('all done (criterion 50)', () => {
  it('shows all done when every step is checked', () => {
    const session = aSession(morningKey, ['m1', 'm2'])
    const state = asView(screenState(morningData(), session, at('mon', '07:00'), 'Alex'), 'allDone')
    expect(state.header).toBe('Morgon · Iväg 07:30')
    expect(state.steps.every((view) => view.checked)).toBe(true)
  })

  it('stays all done after the end time', () => {
    const session = aSession(morningKey, ['m1', 'm2'])
    const state = screenState(morningData(), session, at('mon', '08:15'), 'Alex')
    expect(state.view).toBe('allDone')
  })

  it('goes back to the active view when a step is unchecked', () => {
    const session = aSession(morningKey, ['m2'])
    const state = screenState(morningData(), session, at('mon', '07:00'), 'Alex')
    expect(state.view).toBe('active')
  })
})

describe('stale and unknown check-offs', () => {
  it('counts a session of another occurrence as nothing checked (criterion 33)', () => {
    const session = aSession(sessionKey('tue', 'morning'), ['m1', 'm2'])
    const state = asView(screenState(morningData(), session, at('mon', '07:00'), 'Alex'), 'active')
    expect(state.current.id).toBe('m1')
    expect(state.steps.every((view) => !view.checked)).toBe(true)
  })

  it('ignores check-offs for steps that no longer exist (criterion 85)', () => {
    const session = aSession(morningKey, ['m1', 'removed-step'])
    const state = asView(screenState(morningData(), session, at('mon', '07:00'), 'Alex'), 'active')
    expect(state.current.id).toBe('m2')
    expect(state.steps.map((view) => view.checked)).toEqual([true, false])
  })

  it('does not count unknown check-offs towards all done', () => {
    const session = aSession(morningKey, ['m1', 'removed-step', 'another-gone'])
    const state = screenState(morningData(), session, at('mon', '07:00'), 'Alex')
    expect(state.view).toBe('active')
  })

  it('shows all done when the only unchecked step is removed (criterion 85)', () => {
    const data = removeStep(morningData(), 'morning', 'm2')
    const session = aSession(morningKey, ['m1'])
    const state = screenState(data, session, at('mon', '07:00'), 'Alex')
    expect(state.view).toBe('allDone')
  })

  it('shows all done when a checked step is removed and the rest are checked', () => {
    const data = removeStep(morningData(), 'morning', 'm1')
    const session = aSession(morningKey, ['m1', 'm2'])
    const state = screenState(data, session, at('mon', '07:00'), 'Alex')
    expect(state.view).toBe('allDone')
  })

  it('shows the rest view when every step is removed (criterion 85)', () => {
    const data = removeStep(removeStep(morningData(), 'morning', 'm1'), 'morning', 'm2')
    const session = aSession(morningKey, ['m1', 'm2'])
    const state = screenState(data, session, at('mon', '07:00'), 'Alex')
    expect(state.view).toBe('rest')
  })
})
