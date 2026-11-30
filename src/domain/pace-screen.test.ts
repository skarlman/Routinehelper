import { describe, expect, it } from 'vitest'
import { aPersonData, aSession, aStep, at, sessionKey } from '@/test/builders'
import { screenState, type ScreenState } from './screen'

function asView<V extends ScreenState['view']>(
  state: ScreenState,
  view: V,
): Extract<ScreenState, { view: V }> {
  if (state.view !== view) throw new Error(`expected view ${view} but got ${state.view}`)
  return state as Extract<ScreenState, { view: V }>
}

/** Monday morning, walking 07:30 and driving 07:45: three steps of 5, 10 and 15 minutes. */
const morning = () =>
  aPersonData()
    .withSteps('morning', [
      aStep().withId('s1').withMinutes(5).build(),
      aStep().withId('s2').withMinutes(10).build(),
      aStep().withId('s3').withMinutes(15).build(),
    ])
    .withEndTime('morning', 'mon', '07:30')
    .withDrive('mon', '07:45')
    .build()
const key = sessionKey('mon', 'morning')

const paceAt = (time: string, session = aSession(key)) =>
  asView(screenState(morning(), session, at('mon', time), 'Alex'), 'active').pace

describe('pace in the active screen state (40)', () => {
  it('is on track while the minutes left cover the steps after the current one', () => {
    expect(paceAt('07:00')).toBe('onTrack')
  })

  it('is on track at the last minute before the grace runs out', () => {
    // 23 minutes left; after the current step 25.
    expect(paceAt('07:07')).toBe('onTrack')
  })

  it('turns tight a minute later, when the screen state is evaluated again', () => {
    // 22 minutes left; after the current step 25.
    expect(paceAt('07:08')).toBe('tight')
  })

  it('uses the minutes the timer shows: rounded up', () => {
    const now = new Date(at('mon', '07:07').getTime() + 30_000)

    const state = asView(screenState(morning(), aSession(key), now, 'Alex'), 'active')

    expect(state.remaining.minutes).toBe(23)
    expect(state.pace).toBe('onTrack')
  })

  it('goes back to on track at once when the current step is checked off', () => {
    expect(paceAt('07:08')).toBe('tight')

    expect(paceAt('07:08', aSession(key, ['s1']))).toBe('onTrack')
  })

  it('follows an unchecked step: it turns tight again', () => {
    expect(paceAt('07:08', aSession(key, ['s1']))).toBe('onTrack')

    expect(paceAt('07:08', aSession(key, []))).toBe('tight')
  })

  it('is on track on the last unchecked step until the end time', () => {
    expect(paceAt('07:29', aSession(key, ['s1', 's2']))).toBe('onTrack')
  })

  it('follows a transport switch: the ride time leaves more minutes', () => {
    expect(paceAt('07:08')).toBe('tight')

    expect(paceAt('07:08', aSession(key, [], { transportOverride: 'drive' }))).toBe('onTrack')
  })

  it('follows a switch back to walking: the earlier end time makes it tight', () => {
    const driving = aSession(key, [], { transportOverride: 'drive' })
    const walking = aSession(key, [], { transportOverride: 'walk' })

    expect(paceAt('07:08', driving)).toBe('onTrack')
    expect(paceAt('07:08', walking)).toBe('tight')
  })

  it('counts a temporary step among the steps still to do', () => {
    const extra = aStep().withId('extra').withMinutes(10).build()

    expect(paceAt('07:00')).toBe('onTrack')
    expect(paceAt('07:00', aSession(key, [], { extraSteps: [extra] }))).toBe('tight')
  })

  it('does not count a temporary step that is checked off', () => {
    const extra = aStep().withId('extra').withMinutes(10).build()
    const session = aSession(key, ['s1', 'extra'], { extraSteps: [extra] })

    // After the current step s2: s3 = 15; 13 minutes left is 2 over.
    expect(paceAt('07:17', session)).toBe('onTrack')
  })

  it('ignores the session of another occurrence', () => {
    const stale = aSession(sessionKey('tue', 'morning'), ['s1'])

    expect(paceAt('07:08', stale)).toBe('tight')
  })

  it('is part of the afternoon and evening as well', () => {
    const data = aPersonData()
      .withSteps('afternoon', [
        aStep().withId('a1').withMinutes(10).build(),
        aStep().withId('a2').withMinutes(20).build(),
      ])
      .withEndTime('afternoon', 'mon', '17:00')
      .build()

    const state = asView(screenState(data, null, at('mon', '16:46'), 'Alex'), 'active')

    // 14 minutes left; after the current step 20: 6 over.
    expect(state.pace).toBe('tight')
  })
})

describe('no pace outside the active view (44)', () => {
  it('has no pace in the time-up state', () => {
    const state = asView(screenState(morning(), null, at('mon', '07:40'), 'Alex'), 'timeUp')

    expect('pace' in state).toBe(false)
  })

  it('has no pace in the all-done state', () => {
    const session = aSession(key, ['s1', 's2', 's3'])

    const state = asView(screenState(morning(), session, at('mon', '07:00'), 'Alex'), 'allDone')

    expect('pace' in state).toBe(false)
  })

  it('has no pace in the rest state', () => {
    const state = asView(screenState(morning(), null, at('mon', '12:00'), 'Alex'), 'rest')

    expect('pace' in state).toBe(false)
  })
})
