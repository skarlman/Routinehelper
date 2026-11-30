/** What can be open on top of the Nu view or rest view. A history entry carries only this. */
export const LAYER_NAMES = ['edit', 'newPerson', 'sheet'] as const
export type LayerName = (typeof LAYER_NAMES)[number]

/** The browser's history as the app uses it: one entry per open layer, so that the system
 * back button closes the top layer. No URL ever changes. */
export interface HistoryPort {
  /** A layer was opened: adds one history entry. */
  push: (layer: LayerName) => void
  /** `count` layers were closed in the UI: removes their entries, without telling the back
   * listeners. */
  drop: (count: number) => void
  /** `listener` is called once for every layer the system back button closes. Returns the
   * function that unsubscribes. */
  onBack: (listener: () => void) => () => void
}

/** The depth of the layer entry a history state belongs to; 0 for anything that is not one of
 * the app's own entries. `history.state` is untrusted: only the known shape counts. */
function depthOf(state: unknown): number {
  if (typeof state !== 'object' || state === null) return 0
  const { rutinLayer, depth } = state as { rutinLayer?: unknown; depth?: unknown }
  const known = (LAYER_NAMES as readonly unknown[]).includes(rutinLayer)
  return known && typeof depth === 'number' && Number.isInteger(depth) && depth > 0 ? depth : 0
}

/** The real adapter over `window.history`. Entries carry `{ rutinLayer, depth }` and no URL. */
export function createBrowserHistory(win: Window): HistoryPort {
  const listeners = new Set<() => void>()
  /** How many layers have an entry now. */
  let depth = 0
  /** Popstate events still to come from this adapter's own `go` and `back` calls. */
  let ownMoves = 0

  // After a reload the entry the page starts on may still carry a layer's state. No layer is
  // open now: without this, back onto that entry would look like a move forward.
  if (depthOf(win.history.state) > 0) win.history.replaceState(null, '')

  win.addEventListener('popstate', (event) => {
    if (ownMoves > 0) {
      ownMoves -= 1
      return
    }
    const target = depthOf(event.state)
    if (target < depth) {
      const closed = depth - target
      depth = target
      for (let layer = 0; layer < closed; layer += 1) {
        for (const listener of [...listeners]) listener()
      }
    } else if (target > 0) {
      // The forward button, or an entry left from before a reload: that layer is closed and
      // stays closed. Step off its entry again.
      ownMoves += 1
      win.history.back()
    }
  })

  return {
    push(layer) {
      depth += 1
      win.history.pushState({ rutinLayer: layer, depth }, '')
    },
    drop(count) {
      const closed = Math.min(count, depth)
      if (closed <= 0) return
      depth -= closed
      ownMoves += 1
      win.history.go(-closed)
    },
    onBack(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

/** A history that keeps no entries, for an app rendered without one. */
export const noHistory: HistoryPort = {
  push: () => undefined,
  drop: () => undefined,
  onBack: () => () => undefined,
}
