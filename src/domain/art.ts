import type { CatalogStep } from '@/catalog'
import { AVATARS } from './avatars'
import type { RoutineKind } from './model'
import type { Pace } from './pace'

/** Whether the manifest lists a file. */
export type HasArt = (name: string) => boolean

const DAY_START = 5 * 60
const NIGHT_START = 18 * 60

const ifListed = (name: string, has: HasArt): string | null => (has(name) ? name : null)

/** The picture of an avatar the app knows, or null: the emoji is shown instead. */
export function avatarArt(avatarId: string, has: HasArt): string | null {
  if (!AVATARS.some((avatar) => avatar.id === avatarId)) return null
  return ifListed(`avatar-${avatarId}.webp`, has)
}

/** The picture of a suggestion in the catalog. */
export function suggestionArt(suggestion: CatalogStep, has: HasArt): string | null {
  return ifListed(`step-${suggestion.id}.webp`, has)
}

/** The picture of a step that came from the catalog and still has the catalog's emoji. A step
 * whose emoji was changed shows that emoji: the user chose it. */
export function stepArt(
  step: { catalogId?: string | undefined; emoji: string },
  catalog: readonly CatalogStep[],
  has: HasArt,
): string | null {
  const entry = catalog.find((candidate) => candidate.id === step.catalogId)
  if (entry === undefined || entry.emoji !== step.emoji) return null
  return suggestionArt(entry, has)
}

/** The celebration of a routine: a still, and a short video when there is one. */
export function celebrationArt(
  kind: RoutineKind,
  has: HasArt,
): { still: string; video: string | null } | null {
  const still = ifListed(`celebrate-${kind}.webp`, has)
  if (still === null) return null
  return { still, video: ifListed(`celebrate-${kind}.webm`, has) }
}

/** The rest view's picture: day from 05:00 to 17:59, night otherwise. */
export function restArt(minuteOfDay: number, has: HasArt): string | null {
  const day = minuteOfDay >= DAY_START && minuteOfDay < NIGHT_START
  return ifListed(day ? 'rest-day.webp' : 'rest-night.webp', has)
}

/** The picture next to the time-up text. The afternoon has none. */
export function timeUpArt(kind: RoutineKind, has: HasArt): string | null {
  if (kind === 'afternoon') return null
  return ifListed(`timeup-${kind}.webp`, has)
}

/** The picture of the pace row: the bird at rest, or lifting off. */
export function paceArt(pace: Pace, has: HasArt): string | null {
  return ifListed(pace === 'onTrack' ? 'pace-calm.webp' : 'pace-go.webp', has)
}

export function welcomeArt(has: HasArt): string | null {
  return ifListed('welcome.webp', has)
}

/** A text that stands under a picture: without the emoji at its end, which the picture
 * replaces. A text that is only an emoji, or has none at the end, is returned as it is. */
export function textBesidePicture(text: string): string {
  const short = text.replace(/\s*\p{Extended_Pictographic}\uFE0F?$/u, '')
  return short === '' ? text : short
}
