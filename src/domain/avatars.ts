export interface Avatar {
  id: string
  emoji: string
  /** Accessible name (Swedish). */
  name: string
}

/** The avatars a person can choose, in the order they are offered. `Person.avatar` stores the id. */
export const AVATARS: readonly Avatar[] = [
  { id: 'fox', emoji: '🦊', name: 'Räv' },
  { id: 'bear', emoji: '🐻', name: 'Björn' },
  { id: 'panda', emoji: '🐼', name: 'Panda' },
  { id: 'koala', emoji: '🐨', name: 'Koala' },
  { id: 'lion', emoji: '🦁', name: 'Lejon' },
  { id: 'frog', emoji: '🐸', name: 'Groda' },
  { id: 'octopus', emoji: '🐙', name: 'Bläckfisk' },
  { id: 'unicorn', emoji: '🦄', name: 'Enhörning' },
  { id: 'turtle', emoji: '🐢', name: 'Sköldpadda' },
  { id: 'owl', emoji: '🦉', name: 'Uggla' },
  { id: 'whale', emoji: '🐳', name: 'Val' },
  { id: 'bee', emoji: '🐝', name: 'Bi' },
]

/** The avatar that is selected until the person picks one. */
export const FIRST_AVATAR_ID = 'fox'

const UNKNOWN = { emoji: '🙂', name: 'Bild' }

/** Emoji and name for a stored avatar id. An id the app does not know is shown as 🙂; the
 * stored string itself is never rendered. */
export function avatarOf(id: string): { emoji: string; name: string } {
  return AVATARS.find((avatar) => avatar.id === id) ?? UNKNOWN
}
