import { describe, expect, it } from 'vitest'
import { textBesidePicture } from './art'
import { NO_ROUTINE_TEXT, TIME_UP_TEXT } from './copy'
import { greeting } from './rest'

// Phase G UI review: a text that stands under a picture does not end with an emoji as well.
describe('textBesidePicture', () => {
  it('drops an emoji at the end and the space before it', () => {
    expect(textBesidePicture('Hello there 🎒')).toBe('Hello there')
    expect(textBesidePicture('Hello there 🌙')).toBe('Hello there')
  })

  it('drops an emoji with a variation selector', () => {
    expect(textBesidePicture('Hello ☀️')).toBe('Hello')
  })

  it('leaves a text without an emoji at the end as it is', () => {
    expect(textBesidePicture('Hello there')).toBe('Hello there')
    expect(textBesidePicture('🎒 first, then text')).toBe('🎒 first, then text')
    expect(textBesidePicture('Done by 07:30')).toBe('Done by 07:30')
  })

  it('never returns an empty text', () => {
    expect(textBesidePicture('🎒')).toBe('🎒')
  })

  it.each([
    TIME_UP_TEXT.morning,
    TIME_UP_TEXT.evening,
    NO_ROUTINE_TEXT,
    greeting(new Date(2026, 0, 5, 7, 0), 'Alex'),
    greeting(new Date(2026, 0, 5, 23, 0), 'Alex'),
  ])('shortens "%s" and keeps its words', (text) => {
    const short = textBesidePicture(text)
    expect(short.length).toBeLessThan(text.length)
    expect(text.startsWith(short)).toBe(true)
    expect(short).toMatch(/[\p{L}\d]$/u)
  })
})
