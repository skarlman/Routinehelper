import type { Theme } from './model'

/** What the themes are called in the UI ("Tema"). */
export const THEME_NAME: Record<Theme, string> = {
  akvarell: 'Akvarell',
  skog: 'Skog',
  skymning: 'Skymning',
}

/** The theme of a new person, and of the welcome screen. */
export const DEFAULT_THEME: Theme = 'akvarell'
