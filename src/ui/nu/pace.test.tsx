import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { textBesidePicture } from '@/domain/art'
import { PACE_LABEL, PACE_TEXT } from '@/domain/copy'
import { KEYS } from '@/ports/storage'
import { aPersonData, aSession, aStep, at, sessionKey, TEST_PERSON_ID } from '@/test/builders'
import {
  advance,
  becomeVisibleAt,
  follows,
  restoreEnvironment,
  snapshot,
  startApp,
} from '@/test/render-app'

afterEach(restoreEnvironment)

const MINUTE = 60_000
const key = sessionKey('mon', 'morning')

/** Monday morning, walking 07:30 and driving 07:45: "Strumpor" (5 min), "Frukost" (10 min) and
 * "Tänder" (15 min). The first step is current and 25 minutes follow it, so 25 minutes left or
 * fewer is tight. */
const morning = () =>
  aPersonData()
    .withSteps('morning', [
      aStep().withId('s1').withText('Strumpor').withMinutes(5).build(),
      aStep().withId('s2').withText('Frukost').withMinutes(10).build(),
      aStep().withId('s3').withText('Tänder').withMinutes(15).build(),
    ])
    .withEndTime('morning', 'mon', '07:30')
    .withDrive('mon', '07:45')

const ON_TRACK = at('mon', '07:04')
const TIGHT = at('mon', '07:05')

const paceRow = () => screen.getByRole('status', { name: PACE_LABEL })
const paceRows = () => screen.queryAllByRole('status', { name: PACE_LABEL })
const nuCard = () => screen.getByRole('region', { name: 'Nu' })
const done = () => within(nuCard()).getByRole('button', { name: 'Klart ✓' })
const images = (root: ParentNode) => Array.from(root.querySelectorAll('img'))
const artName = (url: string | null) => /art\/([^/]+)$/.exec(url ?? '')?.[1] ?? null

describe('the pace row in the active view (41)', () => {
  it('is one status region with its own accessible name', () => {
    startApp({ now: ON_TRACK, data: morning().build() })

    expect(paceRows()).toHaveLength(1)
  })

  it('says it is on track while the steps fit the time left', () => {
    startApp({ now: ON_TRACK, data: morning().build() })

    expect(paceRow()).toHaveTextContent(PACE_TEXT.onTrack)
    expect(paceRow()).not.toHaveTextContent(PACE_TEXT.tight)
  })

  it('says it is a good moment to move on when the current step has run past its slot', () => {
    startApp({ now: TIGHT, data: morning().build() })

    expect(paceRow()).toHaveTextContent(PACE_TEXT.tight)
    expect(paceRow()).not.toHaveTextContent(PACE_TEXT.onTrack)
  })

  it('sits under the timer text and above the Nu card', () => {
    startApp({ now: ON_TRACK, data: morning().build() })

    expect(follows(screen.getByText('26 min kvar'), paceRow())).toBe(true)
    expect(follows(paceRow(), nuCard())).toBe(true)
  })

  it('shows the calm picture with the text without its emoji when the art is there', () => {
    startApp({
      now: ON_TRACK,
      data: morning().build(),
      art: ['pace-calm.webp', 'pace-go.webp'],
    })

    expect(images(paceRow()).map((image) => artName(image.getAttribute('src')))).toContain(
      'pace-calm.webp',
    )
    expect(paceRow()).toHaveTextContent(textBesidePicture(PACE_TEXT.onTrack))
    expect(images(paceRow()).every((image) => image.getAttribute('alt') === '')).toBe(true)
  })

  it('shows the go picture when it is tight', () => {
    startApp({ now: TIGHT, data: morning().build(), art: ['pace-calm.webp', 'pace-go.webp'] })

    expect(images(paceRow()).map((image) => artName(image.getAttribute('src')))).toContain(
      'pace-go.webp',
    )
    expect(paceRow()).toHaveTextContent(textBesidePicture(PACE_TEXT.tight))
  })

  it('shows the whole line with its emoji when the art is missing', () => {
    startApp({ now: TIGHT, data: morning().build(), art: [] })

    expect(images(paceRow())).toEqual([])
    expect(paceRow()).toHaveTextContent(PACE_TEXT.tight)
  })

  it('is shown for an afternoon and an evening too', () => {
    const data = aPersonData()
      .withSteps('afternoon', [aStep().withMinutes(5).build(), aStep().withMinutes(20).build()])
      .withEndTime('afternoon', 'mon', '17:00')
      .build()

    startApp({ now: at('mon', '16:50'), data })

    expect(paceRows()).toHaveLength(1)
  })
})

describe('the pace row is not shown in the other views (44)', () => {
  it('is not shown once the end time has passed', () => {
    startApp({ now: at('mon', '07:40'), data: morning().build() })

    expect(screen.getByRole('region', { name: 'Nu' })).toBeInTheDocument()
    expect(paceRows()).toHaveLength(0)
  })

  it('is not shown when every step is checked off', () => {
    startApp({
      now: ON_TRACK,
      data: morning().build(),
      session: aSession(key, ['s1', 's2', 's3']),
    })

    expect(paceRows()).toHaveLength(0)
  })

  it('is not shown in the rest view', () => {
    startApp({ now: at('mon', '12:00'), data: morning().build() })

    expect(paceRows()).toHaveLength(0)
  })

  it('goes away when the end time passes while the app is open', () => {
    startApp({ now: at('mon', '07:28'), data: morning().build() })
    expect(paceRows()).toHaveLength(1)

    advance(3 * MINUTE)

    expect(paceRows()).toHaveLength(0)
  })

  it('goes away when the last step is checked off', async () => {
    const { user } = startApp({
      now: ON_TRACK,
      data: morning().build(),
      session: aSession(key, ['s1', 's2']),
    })
    expect(paceRows()).toHaveLength(1)

    await user.click(done())

    expect(paceRows()).toHaveLength(0)
  })
})

describe('pace follows what happens (40, 42)', () => {
  it('turns tight when a minute passes and the step has run past its slot', () => {
    startApp({ now: ON_TRACK, data: morning().build() })
    expect(paceRow()).toHaveTextContent(PACE_TEXT.onTrack)

    advance(MINUTE)

    expect(paceRow()).toHaveTextContent(PACE_TEXT.tight)
  })

  it('is evaluated again when the page becomes visible after a while', () => {
    startApp({ now: ON_TRACK, data: morning().build() })

    becomeVisibleAt(at('mon', '07:15'))

    expect(paceRow()).toHaveTextContent(PACE_TEXT.tight)
  })

  it('shows on track at once when the current step is checked off', async () => {
    const { user } = startApp({ now: TIGHT, data: morning().build() })
    expect(paceRow()).toHaveTextContent(PACE_TEXT.tight)

    await user.click(done())

    expect(paceRow()).toHaveTextContent(PACE_TEXT.onTrack)
  })

  it('turns tight again when a step is unchecked', async () => {
    const { user } = startApp({
      now: TIGHT,
      data: morning().build(),
      session: aSession(key, ['s1']),
    })
    expect(paceRow()).toHaveTextContent(PACE_TEXT.onTrack)

    await user.click(screen.getByRole('checkbox', { name: 'Strumpor' }))

    expect(paceRow()).toHaveTextContent(PACE_TEXT.tight)
  })

  it('follows a transport switch: the ride time leaves more time', async () => {
    const { user } = startApp({ now: TIGHT, data: morning().build() })
    expect(paceRow()).toHaveTextContent(PACE_TEXT.tight)

    await user.click(screen.getByRole('button', { name: /Byt till skjuts/ }))

    expect(paceRow()).toHaveTextContent(PACE_TEXT.onTrack)
  })

  it('follows a temporary step', () => {
    const extra = aStep().withId('extra').withText('Hitta mössan').withMinutes(10).build()
    startApp({
      now: at('mon', '07:00'),
      data: morning().build(),
      session: aSession(key, [], { extraSteps: [extra] }),
    })

    expect(paceRow()).toHaveTextContent(PACE_TEXT.tight)
  })

  it('is on track on the last unchecked step until the end time', () => {
    startApp({
      now: at('mon', '07:29'),
      data: morning().build(),
      session: aSession(key, ['s1', 's2']),
    })

    expect(paceRow()).toHaveTextContent(PACE_TEXT.onTrack)
  })
})

describe('the pace row is a polite status region that announces a change once (45)', () => {
  it('is the same element across the minute ticks and across a change of state', () => {
    startApp({ now: at('mon', '07:03'), data: morning().build() })
    const row = paceRow()

    advance(MINUTE)
    advance(MINUTE)
    advance(MINUTE)

    expect(paceRow()).toBe(row)
    expect(row.isConnected).toBe(true)
    expect(row).toHaveTextContent(PACE_TEXT.tight)
  })

  it('is the same element after a check-off', async () => {
    const { user } = startApp({ now: TIGHT, data: morning().build() })
    const row = paceRow()

    await user.click(done())

    expect(paceRow()).toBe(row)
    expect(row).toHaveTextContent(PACE_TEXT.onTrack)
  })

  it('changes nothing in the region while the minutes tick and the state stays', () => {
    startApp({ now: at('mon', '07:00'), data: morning().build() })
    const row = paceRow()
    const changes: MutationRecord[] = []
    const observer = new MutationObserver((records) => changes.push(...records))
    observer.observe(row, { subtree: true, childList: true, characterData: true, attributes: true })

    advance(MINUTE)
    advance(MINUTE)
    advance(MINUTE)
    changes.push(...observer.takeRecords())
    observer.disconnect()

    expect(changes).toEqual([])
  })

  it('does not contain the minutes left or anything that changes every minute', () => {
    startApp({ now: at('mon', '07:00'), data: morning().build() })

    expect(paceRow().textContent).not.toMatch(/\d/)
  })

  it('is not an assertive alert', () => {
    startApp({ now: ON_TRACK, data: morning().build() })

    expect(paceRow()).not.toHaveAttribute('aria-live', 'assertive')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('nothing about pace is stored (49)', () => {
  const pacesWords = ['pace', 'ontrack', 'tight']

  it('writes no pace to storage when the state changes on a tick and on a check-off', async () => {
    const { user, storage } = startApp({ now: ON_TRACK, data: morning().build() })
    advance(MINUTE)
    await user.click(done())
    advance(MINUTE)

    const stored = Object.values(snapshot(storage)).join('\n').toLowerCase()

    for (const word of pacesWords) {
      expect(stored).not.toContain(word)
    }
  })

  it('keeps the session to its known fields after a check-off', async () => {
    const { user, storage } = startApp({ now: TIGHT, data: morning().build() })

    await user.click(done())

    const raw = JSON.parse(storage.web.getItem(KEYS.session(TEST_PERSON_ID)) ?? '{}') as object
    expect(Object.keys(raw).sort()).toEqual(['checked', 'chimed', 'extraSteps', 'key'])
  })
})

describe('pace does not change anything else (46)', () => {
  it('leaves the timer text, the Nu card and the list the same in both states', () => {
    startApp({ now: ON_TRACK, data: morning().build() })
    expect(within(nuCard()).getByText('Strumpor')).toBeInTheDocument()

    advance(MINUTE)

    expect(within(nuCard()).getByText('Strumpor')).toBeInTheDocument()
    expect(screen.getByText('25 min kvar')).toBeInTheDocument()
    expect(screen.getAllByRole('checkbox')).toHaveLength(2)
  })

  it('plays no sound and makes no new request for the wake lock when it turns tight', () => {
    // The next step's own chime falls on the same minute; here it has already played.
    const { sound, wakeLock } = startApp({
      now: ON_TRACK,
      data: morning().build(),
      session: aSession(key, [], { chimed: ['s1', 's2'] }),
    })
    const played = [...sound.played]
    const requests = wakeLock.requests

    advance(MINUTE)

    expect(sound.played).toEqual(played)
    expect(wakeLock.requests).toBe(requests)
  })
})
