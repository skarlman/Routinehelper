import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { offsetClock, systemClock, type Clock } from './clock'

const HOUR_MS = 60 * 60 * 1000

describe('clocks', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 10, 23, 7, 0, 0))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const base: Clock = { now: () => new Date(Date.now()) }

  it('systemClock reads the system time', () => {
    expect(systemClock.now()).toEqual(new Date(2026, 10, 23, 7, 0, 0))
  })

  it('systemClock follows the system time as it advances', () => {
    vi.advanceTimersByTime(90_000)
    expect(systemClock.now()).toEqual(new Date(2026, 10, 23, 7, 1, 30))
  })

  it('offsetClock runs ahead of its base by the offset', () => {
    const clock = offsetClock(base, 3 * HOUR_MS)
    expect(clock.now().getTime()).toBe(base.now().getTime() + 3 * HOUR_MS)
  })

  it('offsetClock runs behind its base with a negative offset', () => {
    const clock = offsetClock(base, -HOUR_MS)
    expect(clock.now()).toEqual(new Date(2026, 10, 23, 6, 0, 0))
  })

  it('offsetClock keeps running with its base', () => {
    const clock = offsetClock(base, 3 * HOUR_MS)
    vi.advanceTimersByTime(5 * 60_000)
    expect(clock.now()).toEqual(new Date(2026, 10, 23, 10, 5, 0))
  })

  it('offsetClock with offset 0 equals its base', () => {
    expect(offsetClock(base, 0).now()).toEqual(base.now())
  })
})
