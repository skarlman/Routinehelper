import { describe, expect, it } from 'vitest'
import { replaceEmoji } from './edit'

describe('replaceEmoji', () => {
  it('keeps only the new emoji when it was added after the old one', () => {
    expect(replaceEmoji('🥣', '🥣🥞')).toBe('🥞')
  })

  it('keeps only the new emoji when it was added before the old one', () => {
    expect(replaceEmoji('🥣', '🥞🥣')).toBe('🥞')
  })

  it('treats a multi-code-point emoji as one', () => {
    expect(replaceEmoji('🍽️', '🍽️👨‍👩‍👧')).toBe('👨‍👩‍👧')
  })

  it('leaves a single emoji alone', () => {
    expect(replaceEmoji('🥣', '🥞')).toBe('🥞')
  })

  it('leaves an emptied field alone', () => {
    expect(replaceEmoji('🥣', '')).toBe('')
  })

  it('leaves the input alone when the old emoji is not part of it', () => {
    expect(replaceEmoji('🥣', 'ab')).toBe('ab')
  })

  it('leaves the same emoji picked twice for the validation to reject', () => {
    expect(replaceEmoji('🥣', '🥣🥣')).toBe('🥣🥣')
  })
})
