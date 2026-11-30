import { describe, expect, it } from 'vitest'
import { at } from '@/test/builders'
import { discFraction, remainingMinutes, remainingText } from './timer'

describe('remainingMinutes (criterion 26)', () => {
  const end = at('mon', '07:30')

  it('rounds 22 minutes and 1 second up to 23', () => {
    const now = new Date(end.getTime() - (22 * 60 + 1) * 1000)
    expect(remainingMinutes(end, now)).toBe(23)
  })

  it('gives whole minutes exactly on a minute', () => {
    expect(remainingMinutes(end, at('mon', '07:07'))).toBe(23)
  })

  it('gives 1 when only seconds remain', () => {
    expect(remainingMinutes(end, new Date(end.getTime() - 1000))).toBe(1)
  })

  it('gives 0 exactly at the end time', () => {
    expect(remainingMinutes(end, end)).toBe(0)
  })

  it('is zero or negative after the end time', () => {
    expect(remainingMinutes(end, new Date(end.getTime() + 1000))).toBeLessThanOrEqual(0)
    expect(remainingMinutes(end, at('mon', '08:00'))).toBeLessThanOrEqual(0)
  })

  it('counts more than 60 minutes as such', () => {
    expect(remainingMinutes(end, at('mon', '05:10'))).toBe(140)
  })
})

describe('discFraction (criteria 26, 28)', () => {
  it('is full above 60 minutes', () => {
    expect(discFraction(61)).toBe(1)
    expect(discFraction(600)).toBe(1)
  })

  it('is full at 60 minutes', () => {
    expect(discFraction(60)).toBe(1)
  })

  it('is half at 30 minutes', () => {
    expect(discFraction(30)).toBe(0.5)
  })

  it('is one sixtieth at 1 minute', () => {
    expect(discFraction(1)).toBeCloseTo(1 / 60, 10)
  })

  it('is empty at 0 minutes', () => {
    expect(discFraction(0)).toBe(0)
  })

  it('never goes below zero after the end time', () => {
    expect(discFraction(-5)).toBe(0)
  })
})

describe('remainingText (criterion 27)', () => {
  it.each([
    [23, '23 min kvar'],
    [60, '60 min kvar'],
    [1, '1 min kvar'],
    [61, '1 tim 1 min kvar'],
    [140, '2 tim 20 min kvar'],
    [120, '2 tim kvar'],
  ])('shows %i minutes as "%s"', (minutes, text) => {
    expect(remainingText(minutes)).toBe(text)
  })

  it('never mentions seconds', () => {
    expect(remainingText(23)).not.toMatch(/sek|s\b/)
  })
})
