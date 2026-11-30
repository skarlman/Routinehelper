import { CATALOG, DEFAULT_ROUTINES } from '../catalog'
import { stepFromSuggestion } from './edit'
import type { PersonData, Step } from './model'

/** A copy of the catalog's default routines (product spec "Standardrutiner") with fresh step
 * ids from `newId`. */
export function defaultPersonData(newId: () => string): PersonData {
  const copySteps = (catalogIds: string[]): Step[] =>
    catalogIds.flatMap((catalogId) => {
      const source = CATALOG.find((candidate) => candidate.id === catalogId)
      return source === undefined ? [] : [stepFromSuggestion(newId(), source)]
    })
  const { morning, afternoon, evening } = DEFAULT_ROUTINES
  return {
    schemaVersion: 2,
    morning: {
      steps: copySteps(morning.stepIds),
      days: morning.walk.map((walk, index) => ({
        wake: morning.wake[index] ?? null,
        walk,
        drive: morning.drive[index] ?? null,
        defaultTransport: 'walk' as const,
      })),
    },
    afternoon: { steps: copySteps(afternoon.stepIds), endTimes: [...afternoon.endTimes] },
    evening: { steps: copySteps(evening.stepIds), endTimes: [...evening.endTimes] },
  }
}
