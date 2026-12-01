import { act, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { NU_MOVE_ON_TEXT, NU_SHORT_MARK } from '@/domain/copy'
import { aPersonData, aSession, aStep, at, sessionKey } from '@/test/builders'
import {
  advance,
  becomeVisibleAt,
  changeTime,
  hidePage,
  readSession,
  restoreEnvironment,
  startApp,
} from '@/test/render-app'

afterEach(restoreEnvironment)

const MINUTE = 60_000

/** Monday morning, walk 07:30 and drive 07:45, walking by default.
 * Steps: "Klä på dig" (m1, 5 min) and "Ät frukost" (m2, 15 min).
 * Planned starts when walking: m1 07:10, m2 07:15. When driving: m1 07:25, m2 07:30. */
const bothTimes = () =>
  aPersonData().withEndTime('morning', 'all', '07:30').withDrive('all', '07:45')
const onlyWalk = () => aPersonData().withEndTime('morning', 'all', '07:30')
const key = sessionKey('mon', 'morning')

const nuCard = () => screen.getByRole('region', { name: 'Nu' })
const heading = () => screen.getByRole('heading', { level: 1 })
const switchToDrive = () => screen.getByRole('button', { name: 'Du går. Byt till skjuts' })
const switchToWalk = () => screen.getByRole('button', { name: 'Skjuts. Byt till att gå' })

describe("today's steps in the Nu view (5)", () => {
  it('leaves out a step that is not active today', () => {
    const data = onlyWalk()
      .withSteps('morning', [
        aStep().withText('Gympapåse').onDays('tue').build(),
        aStep().withText('Klä på dig').build(),
      ])
      .build()

    startApp({ now: at('mon', '07:00'), data })

    expect(within(nuCard()).getByText('Klä på dig')).toBeInTheDocument()
    expect(screen.queryByText('Gympapåse')).not.toBeInTheDocument()
  })

  it('shows the rest view when no step of the routine is active today', () => {
    const data = onlyWalk()
      .withSteps('morning', [aStep().withText('Gympapåse').onDays('tue').build()])
      .build()

    startApp({ now: at('mon', '07:00'), data })

    expect(screen.queryByRole('region', { name: 'Nu' })).not.toBeInTheDocument()
    expect(screen.getByText(/Nästa: Morgon imorgon/)).toBeInTheDocument()
  })
})

describe('transport (36–38)', () => {
  it('shows who walks today as a button to switch, and the walking end time', () => {
    startApp({ now: at('mon', '07:00'), data: bothTimes().build() })

    expect(heading()).toHaveTextContent('Morgon · Iväg 07:30')
    expect(switchToDrive()).toHaveTextContent('Du går')
  })

  it('shows the ride and its end time when that is the default', () => {
    const data = bothTimes().withDefaultTransport('all', 'drive').build()

    startApp({ now: at('mon', '07:00'), data })

    expect(heading()).toHaveTextContent('Morgon · Iväg 07:45')
    expect(switchToWalk()).toHaveTextContent('Skjuts')
  })

  it('moves the end time, the header and the timer at once when the button is pressed', async () => {
    const { user, storage } = startApp({ now: at('mon', '07:00'), data: bothTimes().build() })
    expect(screen.getByText('30 min kvar')).toBeInTheDocument()

    await user.click(switchToDrive())

    expect(heading()).toHaveTextContent('Morgon · Iväg 07:45')
    expect(screen.getByText('45 min kvar')).toBeInTheDocument()
    expect(switchToWalk()).toBeInTheDocument()
    expect(readSession(storage)?.transportOverride).toBe('drive')
  })

  it('keeps the check-offs when the transport is switched', async () => {
    const { user, storage } = startApp({
      now: at('mon', '07:00'),
      data: bothTimes().build(),
      session: aSession(key, ['m1']),
    })

    await user.click(switchToDrive())

    expect(readSession(storage)?.checked).toEqual(['m1'])
    expect(within(nuCard()).getByText('Ät frukost')).toBeInTheDocument()
  })

  it('keeps the switch after a reload during the same morning', async () => {
    const { user, reload } = startApp({ now: at('mon', '07:00'), data: bothTimes().build() })
    await user.click(switchToDrive())

    reload()

    expect(heading()).toHaveTextContent('Morgon · Iväg 07:45')
  })

  it('is back at the default transport at the next occurrence', async () => {
    const { user } = startApp({ now: at('mon', '07:00'), data: bothTimes().build() })
    await user.click(switchToDrive())

    becomeVisibleAt(at('tue', '07:00'))

    expect(heading()).toHaveTextContent('Morgon · Iväg 07:30')
    expect(switchToDrive()).toBeInTheDocument()
  })

  it('shows the transport as plain text, not a button, when only one time is set', () => {
    startApp({ now: at('mon', '07:00'), data: onlyWalk().build() })

    expect(screen.getByText(/Du går/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Byt till/ })).not.toBeInTheDocument()
  })

  it('ignores a stored override that points to a time that has been emptied', () => {
    startApp({
      now: at('mon', '07:00'),
      data: onlyWalk().build(),
      session: aSession(key, [], { transportOverride: 'drive' }),
    })

    expect(heading()).toHaveTextContent('Morgon · Iväg 07:30')
  })

  it('shows no transport in the evening', () => {
    const data = aPersonData().withEndTime('evening', 'mon', '20:30').build()

    startApp({ now: at('mon', '20:00'), data })

    expect(screen.queryByText(/Du går|Skjuts/)).not.toBeInTheDocument()
  })

  it('shows the rest view and drops the session when the earlier time closes the window (39)', async () => {
    const data = bothTimes().withDefaultTransport('all', 'drive').build()
    const { user } = startApp({ now: at('mon', '08:35'), data })

    await user.click(switchToWalk())

    expect(screen.queryByRole('region', { name: 'Nu' })).not.toBeInTheDocument()
  })

  it('keeps the switch until the default window has closed too, so the routine does not reopen (39)', async () => {
    const data = bothTimes().withDefaultTransport('all', 'drive').build()
    const { user, storage } = startApp({ now: at('mon', '08:35'), data })
    await user.click(switchToWalk())

    advance(5 * MINUTE)

    expect(screen.queryByRole('region', { name: 'Nu' })).not.toBeInTheDocument()
    expect(readSession(storage)?.transportOverride).toBe('walk')

    advance(6 * MINUTE)

    expect(screen.queryByRole('region', { name: 'Nu' })).not.toBeInTheDocument()
    expect(readSession(storage)).toBeNull()
  })
})

describe('Nu card time (35)', () => {
  // "Klä på dig" 5 min, then "Ät frukost" 15 min, end 07:30: dressed by 07:15 at the latest.
  const timeLine = () => within(nuCard()).getByText(/\d min|^Dags/)

  it('shows the minutes and the latest time the step should be done', () => {
    startApp({ now: at('mon', '07:07'), data: onlyWalk().build() })

    expect(timeLine()).toHaveTextContent(/^5 min · .*07:15$/)
  })

  it('keeps the same finish time while the clock moves on', () => {
    startApp({ now: at('mon', '07:07'), data: onlyWalk().build() })

    advance(MINUTE)

    expect(timeLine()).toHaveTextContent(/^5 min · .*07:15$/)
  })

  it('shows the minutes there are, with a mark, when there is less time than the step takes', () => {
    startApp({ now: at('mon', '07:12'), data: onlyWalk().build() })

    expect(timeLine()).toHaveTextContent(/3 min · .*07:15$/)
    expect(timeLine()).toHaveTextContent(NU_SHORT_MARK)
  })

  it('shows a calm nudge and no clock time once the finish time has come', () => {
    startApp({ now: at('mon', '07:16'), data: onlyWalk().build() })

    expect(within(nuCard()).getByText(NU_MOVE_ON_TEXT)).toBeInTheDocument()
    expect(within(nuCard()).queryByText(/\d\d:\d\d/)).not.toBeInTheDocument()
  })

  it('gives the next step its own finish time when the current one is done', async () => {
    const { user } = startApp({ now: at('mon', '07:07'), data: onlyWalk().build() })

    await user.click(within(nuCard()).getByRole('button', { name: /Klart/ }))

    expect(timeLine()).toHaveTextContent(/^15 min · .*07:30$/)
  })

  it('moves the finish time later when a later step is checked off first', async () => {
    const { user } = startApp({ now: at('mon', '07:07'), data: onlyWalk().build() })

    await user.click(screen.getByRole('checkbox', { name: /Ät frukost/ }))

    expect(timeLine()).toHaveTextContent(/^5 min · .*07:30$/)
  })

  it('hides the mark from screen readers: it is decoration next to the text', () => {
    startApp({ now: at('mon', '07:12'), data: onlyWalk().build() })

    expect(within(nuCard()).getByText(NU_SHORT_MARK)).toHaveAttribute('aria-hidden', 'true')
  })

  it('moves the finish time back when the later step is unchecked again', async () => {
    const { user } = startApp({ now: at('mon', '07:07'), data: onlyWalk().build() })
    const breakfast = () => screen.getByRole('checkbox', { name: /Ät frukost/ })

    await user.click(breakfast())
    await user.click(breakfast())

    expect(timeLine()).toHaveTextContent(/^5 min · .*07:15$/)
  })

  it('follows the transport: a later end time gives a later finish time', async () => {
    const { user } = startApp({ now: at('mon', '07:07'), data: bothTimes().build() })

    await user.click(switchToDrive())

    expect(timeLine()).toHaveTextContent(/^5 min · .*07:30$/)
  })

  it('shows only the minutes after the end time', () => {
    startApp({ now: at('mon', '07:40'), data: onlyWalk().build() })

    expect(within(nuCard()).getByText('5 min')).toBeInTheDocument()
    expect(within(nuCard()).queryByText(/\d\d:\d\d/)).not.toBeInTheDocument()
  })
})

describe('chimes (62–66)', () => {
  it('plays nothing before the first planned start', () => {
    const { sound } = startApp({ now: at('mon', '07:00'), data: onlyWalk().build() })

    advance(9 * MINUTE)

    expect(sound.played).toEqual([])
  })

  it('plays the step chime on the minute tick that reaches a planned start', () => {
    const { sound, storage } = startApp({ now: at('mon', '07:09'), data: onlyWalk().build() })

    advance(MINUTE)

    expect(sound.played).toEqual(['step'])
    expect(readSession(storage)?.chimed).toEqual(['m1'])
  })

  it('plays one step chime when the app starts with several steps due', () => {
    const { sound, storage } = startApp({ now: at('mon', '07:16'), data: onlyWalk().build() })

    expect(sound.played).toEqual(['step'])
    expect(readSession(storage)?.chimed).toEqual(['m1', 'm2'])
  })

  it('does not chime again for the same steps on later ticks or after a reload', () => {
    const { sound, reload } = startApp({ now: at('mon', '07:16'), data: onlyWalk().build() })

    advance(2 * MINUTE)
    reload()

    expect(sound.played).toEqual(['step'])
  })

  it('does not chime for a step again after it was checked and unchecked', async () => {
    const { sound, user } = startApp({ now: at('mon', '07:16'), data: onlyWalk().build() })

    await user.click(within(nuCard()).getByRole('button', { name: /Klart/ }))
    await user.click(screen.getByRole('checkbox', { name: /Klä på dig/ }))
    advance(MINUTE)

    expect(sound.played).toEqual(['step'])
  })

  it('plays the five-minute chime five minutes before the end time', () => {
    const { sound, storage } = startApp({ now: at('mon', '07:24'), data: onlyWalk().build() })
    expect(sound.played).toEqual(['step'])

    advance(MINUTE)

    expect(sound.played).toEqual(['step', 'five-min'])
    expect(readSession(storage)?.chimed).toEqual(['m1', 'm2', 'five-min'])
  })

  it('plays only the five-minute chime when both apply at once', () => {
    const { sound, storage } = startApp({ now: at('mon', '07:26'), data: onlyWalk().build() })

    expect(sound.played).toEqual(['five-min'])
    expect(readSession(storage)?.chimed).toEqual(['m1', 'm2', 'five-min'])
  })

  it('plays nothing when every step is checked', () => {
    const { sound } = startApp({
      now: at('mon', '07:24'),
      data: onlyWalk().build(),
      session: aSession(key, ['m1', 'm2']),
    })

    advance(2 * MINUTE)

    expect(sound.played).toEqual([])
  })

  it('plays nothing after the end time', () => {
    const { sound } = startApp({ now: at('mon', '07:31'), data: onlyWalk().build() })

    advance(2 * MINUTE)

    expect(sound.played).toEqual([])
  })

  it('is not evaluated while the page is hidden, and catches up when it is visible again', () => {
    const { sound, storage } = startApp({ now: at('mon', '07:09'), data: onlyWalk().build() })

    hidePage()
    advance(3 * MINUTE)
    expect(sound.played).toEqual([])
    expect(readSession(storage)?.chimed ?? []).toEqual([])

    becomeVisibleAt(at('mon', '07:12'))
    expect(sound.played).toEqual(['step'])
  })

  it('is evaluated at once after a transport switch', async () => {
    const data = bothTimes().withDefaultTransport('all', 'drive').build()
    const { sound, user } = startApp({ now: at('mon', '07:12'), data })
    expect(sound.played).toEqual([])

    await user.click(switchToWalk())

    expect(sound.played).toEqual(['step'])
  })

  it("chimes after midnight for a step that is active on the evening's own weekday", () => {
    const data = aPersonData()
      .withEndTime('evening', 'mon', '23:45')
      .withSteps('evening', [aStep().withId('late').onDays('mon').withMinutes(60).build()])
      .build()

    const { sound, storage } = startApp({ now: at('mon', '23:00'), data })

    expect(sound.played).toEqual(['step'])
    expect(readSession(storage)?.key).toBe(sessionKey('mon', 'evening'))
  })

  it('does not replace the open session while the editing screen is open', async () => {
    // The morning (end 12:50) is still open at 13:10. Giving today's afternoon an end time
    // makes the afternoon the open window, with steps already due.
    const data = aPersonData().withEndTime('morning', 'mon', '12:50').build()
    const { user, storage } = startApp({
      now: at('mon', '13:10'),
      data,
      session: aSession(key, ['m1']),
    })
    await user.click(screen.getByRole('button', { name: 'Inställningar' }))
    await user.click(screen.getByRole('tab', { name: 'Eftermiddag' }))

    changeTime(
      within(screen.getByRole('group', { name: 'Tider' })).getByLabelText('Måndag'),
      '13:20',
    )

    expect(readSession(storage)?.key).toBe(key)
    expect(readSession(storage)?.checked).toEqual(['m1'])
  })

  it('records the chimes without playing when the sound is off (66)', () => {
    const { sound, storage } = startApp({
      now: at('mon', '07:16'),
      data: onlyWalk().build(),
      soundOn: false,
    })

    expect(sound.played).toEqual([])
    expect(readSession(storage)?.chimed).toEqual(['m1', 'm2'])
  })

  it('unlocks the sound on the first press anywhere (68)', async () => {
    const { sound, user } = startApp({ now: at('mon', '07:00'), data: onlyWalk().build() })
    expect(sound.unlocks).toBe(0)

    await user.click(screen.getByRole('main'))

    expect(sound.unlocks).toBeGreaterThan(0)
  })

  it('unlocks the sound on the release of a touch, not only on its start', () => {
    const { sound } = startApp({ now: at('mon', '07:00'), data: onlyWalk().build() })

    // A touch pointerdown is no user activation in Chrome; pointerup and touchend are.
    act(() => {
      document.dispatchEvent(new Event('touchend', { bubbles: true }))
    })

    expect(sound.unlocks).toBeGreaterThan(0)
  })

  it('keeps trying to unlock on later presses, in case the first one was refused', async () => {
    const { sound, user } = startApp({ now: at('mon', '07:00'), data: onlyWalk().build() })
    await user.click(screen.getByRole('main'))
    const afterFirst = sound.unlocks

    await user.click(screen.getByRole('main'))

    expect(sound.unlocks).toBeGreaterThan(afterFirst)
  })

  it('unlocks the sound on the first key press', async () => {
    const { sound, user } = startApp({ now: at('mon', '07:00'), data: onlyWalk().build() })

    await user.keyboard('{Tab}')

    expect(sound.unlocks).toBeGreaterThan(0)
  })
})

describe('wake lock (70)', () => {
  it('is held while steps remain before the end time', () => {
    const { wakeLock } = startApp({ now: at('mon', '07:00'), data: onlyWalk().build() })

    expect(wakeLock.held).toBe(true)
  })

  it('is held after the end time while steps remain', () => {
    const { wakeLock } = startApp({ now: at('mon', '07:40'), data: onlyWalk().build() })

    expect(wakeLock.held).toBe(true)
  })

  it('is not requested in the rest view', () => {
    const { wakeLock } = startApp({ now: at('mon', '12:00'), data: onlyWalk().build() })

    expect(wakeLock.requests).toBe(0)
    expect(wakeLock.held).toBe(false)
  })

  it('is not held when everything is already done', () => {
    const { wakeLock } = startApp({
      now: at('mon', '07:00'),
      data: onlyWalk().build(),
      session: aSession(key, ['m1', 'm2']),
    })

    expect(wakeLock.held).toBe(false)
  })

  it('is released when the last step is checked', async () => {
    const { wakeLock, user } = startApp({
      now: at('mon', '07:00'),
      data: onlyWalk().build(),
      session: aSession(key, ['m1']),
    })
    expect(wakeLock.held).toBe(true)

    await user.click(within(nuCard()).getByRole('button', { name: /Klart/ }))

    expect(wakeLock.held).toBe(false)
  })

  it('is released when the window closes', () => {
    const { wakeLock } = startApp({ now: at('mon', '08:29'), data: onlyWalk().build() })
    expect(wakeLock.held).toBe(true)

    advance(MINUTE)

    expect(wakeLock.held).toBe(false)
  })

  it('is released when the page is hidden and requested again when it is visible', () => {
    const { wakeLock } = startApp({ now: at('mon', '07:00'), data: onlyWalk().build() })

    hidePage()
    expect(wakeLock.held).toBe(false)

    becomeVisibleAt(at('mon', '07:01'))
    expect(wakeLock.held).toBe(true)
    expect(wakeLock.requests).toBe(2)
  })

  it('stays held while the editing screen is open', async () => {
    const { wakeLock, user } = startApp({ now: at('mon', '07:00'), data: onlyWalk().build() })

    await user.click(screen.getByRole('button', { name: 'Inställningar' }))

    expect(screen.getByRole('button', { name: 'Tillbaka' })).toBeInTheDocument()
    expect(wakeLock.held).toBe(true)
  })
})
