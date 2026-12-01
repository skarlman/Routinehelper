import { describe, expect, it } from 'vitest'
import { aStep } from '@/test/builders'
import { paceOf } from './pace'

/** Three steps of 5, 10 and 15 minutes: s1 is first, s2 and s3 follow. */
const plan = () => [
  aStep().withId('s1').withMinutes(5).build(),
  aStep().withId('s2').withMinutes(10).build(),
  aStep().withId('s3').withMinutes(15).build(),
]

describe('paceOf: the threshold (40)', () => {
  it('is on track while the minutes left are more than the minutes after the current step', () => {
    // After the current step s1: s2 + s3 = 25 minutes.
    expect(paceOf(plan(), [], 26)).toBe('onTrack')
    expect(paceOf(plan(), [], 60)).toBe('onTrack')
  })

  it('is tight when the steps after the current one need all the minutes left', () => {
    expect(paceOf(plan(), [], 25)).toBe('tight')
  })

  it('is tight when they need more than the minutes left', () => {
    expect(paceOf(plan(), [], 10)).toBe('tight')
  })
})

describe('paceOf: which step is the current one (40)', () => {
  it('gives the current step the benefit of the doubt: it is the first unchecked step', () => {
    // s1 is checked. Current is s2, after it: s3 = 15.
    expect(paceOf(plan(), ['s1'], 15)).toBe('tight')
    expect(paceOf(plan(), ['s1'], 16)).toBe('onTrack')
  })

  it('counts every unchecked step after a step that was checked out of order', () => {
    // s2 checked first. Current is still s1; after it only s3 = 15.
    expect(paceOf(plan(), ['s2'], 15)).toBe('tight')
    expect(paceOf(plan(), ['s2'], 16)).toBe('onTrack')
  })

  it('does not count a checked step that comes after the current one', () => {
    // s3 checked; current s1; after it only s2 = 10.
    expect(paceOf(plan(), ['s3'], 10)).toBe('tight')
    expect(paceOf(plan(), ['s3'], 11)).toBe('onTrack')
  })

  it('ignores check-offs for steps that are not in the list', () => {
    expect(paceOf(plan(), ['gone'], 25)).toBe('tight')
    expect(paceOf(plan(), ['gone'], 26)).toBe('onTrack')
  })

  it('is on track when every step is checked, whatever the minutes left', () => {
    expect(paceOf(plan(), ['s1', 's2', 's3'], 1)).toBe('onTrack')
    expect(paceOf([], [], 1)).toBe('onTrack')
  })

  it('is on track on the last unchecked step, whatever the minutes left (43)', () => {
    for (const left of [1, 2, 30, 59]) {
      expect(paceOf(plan(), ['s1', 's2'], left)).toBe('onTrack')
    }
  })

  it('is on track on a single step routine', () => {
    expect(paceOf([aStep().withMinutes(30).build()], [], 1)).toBe('onTrack')
  })
})

describe('paceOf: following the plan (40)', () => {
  const steps = () => [
    aStep().withId('a').withMinutes(2).build(),
    aStep().withId('b').withMinutes(7).build(),
    aStep().withId('c').withMinutes(4).build(),
    aStep().withId('d').withMinutes(12).build(),
  ]
  const total = 25

  /** The ids checked at planned end of each step up to the minute `elapsed`. */
  function checkedAt(elapsed: number): string[] {
    let end = 0
    return steps().flatMap((step) => {
      end += step.minutes
      return end <= elapsed ? [step.id] : []
    })
  }

  it('is on track at every minute for a child who checks each step at its planned end', () => {
    for (let elapsed = 0; elapsed < total; elapsed += 1) {
      expect(
        paceOf(steps(), checkedAt(elapsed), total - elapsed),
        `at minute ${String(elapsed)}`,
      ).toBe('onTrack')
    }
  })

  it('is on track at every minute for a child who is ahead of the plan', () => {
    for (let elapsed = 0; elapsed < total; elapsed += 1) {
      expect(paceOf(steps(), checkedAt(elapsed + 3), total - elapsed)).toBe('onTrack')
    }
  })

  it('is still on track in the last minute of a step', () => {
    // Step "b" should be checked at minute 9.
    expect(paceOf(steps(), ['a'], total - 8)).toBe('onTrack')
  })

  it('turns tight when a step is unchecked at its planned end', () => {
    expect(paceOf(steps(), ['a'], total - 9)).toBe('tight')
  })

  it('turns on track again when the step is checked off and the next one still has room', () => {
    expect(paceOf(steps(), ['a'], total - 10)).toBe('tight')

    expect(paceOf(steps(), ['a', 'b'], total - 10)).toBe('onTrack')
  })

  it('stays tight after a check-off while the steps after the next one do not fit', () => {
    // At minute 14 with "b" just checked: 11 left, and "d" after the current "c" needs 12.
    expect(paceOf(steps(), ['a', 'b'], total - 14)).toBe('tight')
  })
})

describe('paceOf: purity (49)', () => {
  it('does not change the steps or the check-offs it is given', () => {
    const steps = plan()
    const checked = ['s1']
    const before = structuredClone({ steps, checked })

    paceOf(steps, checked, 5)

    expect({ steps, checked }).toEqual(before)
  })
})
