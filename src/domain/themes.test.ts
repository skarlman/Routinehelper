import { describe, expect, it } from 'vitest'
import { THEMES } from './model'
import { DEFAULT_THEME, THEME_NAME } from './themes'

describe('themes (16)', () => {
  it('has the three themes in the order akvarell, skog, skymning', () => {
    expect(THEMES).toEqual(['akvarell', 'skog', 'skymning'])
  })

  it('names the themes Akvarell, Skog and Skymning', () => {
    expect(THEME_NAME).toEqual({ akvarell: 'Akvarell', skog: 'Skog', skymning: 'Skymning' })
  })

  it('defaults to akvarell', () => {
    expect(DEFAULT_THEME).toBe('akvarell')
  })
})
