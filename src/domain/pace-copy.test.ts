import { describe, expect, it } from 'vitest'
import {
  fitLineText,
  PACE_LABEL,
  PACE_TEXT,
  unfitDaysText,
  unfitText,
  WAKE_FIELD,
  WEEKDAY_NAME,
} from './copy'
import type { Pace } from './pace'

const PACES: Pace[] = ['onTrack', 'tight']

describe('the pace lines (41, 47)', () => {
  it('has one line per state and they differ', () => {
    expect(PACE_TEXT.onTrack).not.toBe('')
    expect(PACE_TEXT.tight).not.toBe('')
    expect(PACE_TEXT.onTrack).not.toBe(PACE_TEXT.tight)
  })

  it.each(PACES)('has no number in the %s line', (pace) => {
    expect(PACE_TEXT[pace]).not.toMatch(/\d/)
  })

  it.each(PACES)('has none of the pressing words in the %s line', (pace) => {
    const text = PACE_TEXT[pace].toLowerCase()

    for (const word of ['skynda', 'bråttom', 'fort', 'hinner inte']) {
      expect(text).not.toContain(word)
    }
  })

  it('has an accessible name for the row', () => {
    expect(PACE_LABEL).not.toBe('')
  })
})

describe('the wake-up field label (88)', () => {
  it('has an emoji and a label', () => {
    expect(WAKE_FIELD.emoji).not.toBe('')
    expect(WAKE_FIELD.label).not.toBe('')
  })
})

describe('the fit line (90)', () => {
  it('names the minutes of work and the latest start', () => {
    const text = fitLineText(41, '06:49')

    expect(text).toContain('41')
    expect(text).toContain('06:49')
  })

  it('names only the work when there is no latest start', () => {
    const text = fitLineText(420, null)

    expect(text).toContain('420')
    expect(text).not.toMatch(/\d\d:\d\d/)
  })
})

describe('the notice that a time does not fit (91)', () => {
  const text = unfitText({ kind: 'morning', work: 41, start: '07:00', end: '07:30', available: 30 })

  it('states the work, the start, the end and the available minutes', () => {
    for (const part of ['41', '07:00', '07:30', '30']) {
      expect(text).toContain(part)
    }
  })

  it('differs from the quiet line', () => {
    expect(text).not.toBe(fitLineText(41, '06:49'))
  })

  // A morning can start earlier (wake up earlier); an afternoon and an evening start when
  // they appear, so their notice must not suggest it.
  it('says something else for an afternoon or evening than for a morning', () => {
    const numbers = { work: 41, start: '13:00', end: '13:30', available: 30 }
    const morning = unfitText({ kind: 'morning', ...numbers })
    const afternoon = unfitText({ kind: 'afternoon', ...numbers })

    expect(afternoon).not.toBe(morning)
    expect(afternoon).toBe(unfitText({ kind: 'evening', ...numbers }))
    expect(afternoon.length).toBeLessThan(morning.length)
  })
})

describe('the tab notice naming the weekdays (92)', () => {
  it('names one weekday', () => {
    expect(unfitDaysText([1])).toContain(WEEKDAY_NAME[1])
  })

  it('names every weekday given', () => {
    const text = unfitDaysText([1, 3, 4])

    for (const index of [1, 3, 4]) {
      expect(text).toContain(WEEKDAY_NAME[index])
    }
  })

  it('does not name a weekday that was not given', () => {
    const text = unfitDaysText([1, 3])

    expect(text).not.toContain(WEEKDAY_NAME[0])
    expect(text).not.toContain(WEEKDAY_NAME[2])
  })
})
