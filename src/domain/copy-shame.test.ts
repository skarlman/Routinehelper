import { describe, expect, it } from 'vitest'
import { CATALOG } from '../catalog'
import * as copy from './copy'

// Criterion 77: no text in the app is shaming. Whole words only, so "senare" and "sedan" pass.
const FORBIDDEN = ['missat', 'sen', 'försenad', 'skynda', 'bråttom']

function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((word) => word !== '')
}

function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.flatMap(strings)
  if (typeof value === 'object' && value !== null) return Object.values(value).flatMap(strings)
  return []
}

function offenders(texts: string[]): string[] {
  return texts.filter((text) => words(text).some((word) => FORBIDDEN.includes(word)))
}

describe('shame-free copy (128)', () => {
  it('the word matcher finds whole words only', () => {
    expect(offenders(['Du har missat det', 'Sen igen', 'Försenad!', 'senare', 'sedan'])).toEqual([
      'Du har missat det',
      'Sen igen',
      'Försenad!',
    ])
  })

  it('the word matcher finds the pressing words "skynda" and "bråttom" (47)', () => {
    expect(offenders(['Skynda dig!', 'Det är bråttom', 'Skyndar', 'Ta det lugnt'])).toEqual([
      'Skynda dig!',
      'Det är bråttom',
    ])
  })

  it('no exported constant in copy.ts contains missat, sen or försenad', () => {
    const constants = Object.values(copy).flatMap((value) =>
      typeof value === 'function' ? [] : strings(value),
    )
    expect(constants.length).toBeGreaterThan(20)
    expect(offenders(constants)).toEqual([])
  })

  it('no text returned by the exported copy functions contains missat, sen or försenad', () => {
    const sampleDays = [true, false, true, false, true, false, true]
    const texts = [
      copy.activeDaysText(sampleDays),
      copy.activeDaysText(sampleDays.map(() => true)),
      copy.activeDaysText(sampleDays.map(() => false)),
      copy.moveLabel('Klä på dig'),
      copy.removeLabel('Klä på dig'),
      copy.positionText('Klä på dig', 3, 10),
      copy.fitLineText(41, '06:49'),
      copy.unfitText({ kind: 'morning', work: 41, start: '07:00', end: '07:30', available: 30 }),
      copy.unfitText({ kind: 'morning', work: 41, start: '07:40', end: '07:30', available: 0 }),
      copy.unfitText({ kind: 'afternoon', work: 41, start: '13:00', end: '13:30', available: 30 }),
      copy.unfitText({ kind: 'evening', work: 41, start: '19:00', end: '19:30', available: 30 }),
      copy.fitLineText(420, null),
      copy.unfitDaysText([1]),
      copy.unfitDaysText([1, 3]),
      copy.unfitDaysText([0, 2, 4]),
    ]
    expect(offenders(texts)).toEqual([])
  })

  it('every exported function of copy.ts is covered by the sample calls above', () => {
    const functions = Object.entries(copy)
      .filter(([, value]) => typeof value === 'function')
      .map(([name]) => name)
      .sort()
    expect(functions).toEqual([
      'activeDaysText',
      'fitLineText',
      'moveLabel',
      'positionText',
      'removeLabel',
      'unfitDaysText',
      'unfitText',
    ])
  })

  it('no catalog step text contains missat, sen or försenad', () => {
    expect(CATALOG.length).toBeGreaterThan(10)
    expect(offenders(CATALOG.flatMap((step) => strings([step.text, step.emoji, step.id])))).toEqual(
      [],
    )
  })
})
