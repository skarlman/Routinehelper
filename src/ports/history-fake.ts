import type { HistoryPort, LayerName } from './history'

/** A History port for tests: remembers the entries and lets the test press "back". */
export interface FakeHistory extends HistoryPort {
  /** The layers that have a history entry now, bottom first. */
  entries: LayerName[]
  /** How many times back was pressed with no entry left (the app would be left). */
  exits: number
  /** The system back button. */
  back: () => void
}

export function createFakeHistory(): FakeHistory {
  const listeners = new Set<() => void>()
  const history: FakeHistory = {
    entries: [],
    exits: 0,
    push: (layer) => {
      history.entries.push(layer)
    },
    drop: (count) => {
      history.entries.splice(Math.max(0, history.entries.length - count))
    },
    onBack: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    back: () => {
      if (history.entries.pop() === undefined) {
        history.exits += 1
        return
      }
      for (const listener of listeners) listener()
    },
  }
  return history
}
