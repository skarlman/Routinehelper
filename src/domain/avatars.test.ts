import { describe, expect, it } from 'vitest'
import { AVATARS, avatarOf } from './avatars'

describe('avatars (13)', () => {
  it('lists the twelve avatars with id, emoji and name in the specified order', () => {
    expect(AVATARS.map((avatar) => [avatar.id, avatar.emoji, avatar.name])).toEqual([
      ['fox', '🦊', 'Räv'],
      ['bear', '🐻', 'Björn'],
      ['panda', '🐼', 'Panda'],
      ['koala', '🐨', 'Koala'],
      ['lion', '🦁', 'Lejon'],
      ['frog', '🐸', 'Groda'],
      ['octopus', '🐙', 'Bläckfisk'],
      ['unicorn', '🦄', 'Enhörning'],
      ['turtle', '🐢', 'Sköldpadda'],
      ['owl', '🦉', 'Uggla'],
      ['whale', '🐳', 'Val'],
      ['bee', '🐝', 'Bi'],
    ])
  })

  it('finds the emoji and name of a known id', () => {
    expect(avatarOf('owl')).toMatchObject({ emoji: '🦉', name: 'Uggla' })
  })

  it('shows an unknown id as 🙂', () => {
    expect(avatarOf('dragon').emoji).toBe('🙂')
  })

  it('shows the iteration 1 placeholder avatar (an emoji, not an id) as 🙂', () => {
    expect(avatarOf('🙂').emoji).toBe('🙂')
  })
})
