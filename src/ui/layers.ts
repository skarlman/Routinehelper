import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { RoutineKind } from '@/domain/model'
import type { HistoryPort } from '@/ports/history'

/** What is open on top of the Nu view or rest view. `kind` is the editing tab to open, or to
 * return to from the new-person screen. A sheet's content belongs to the screen that opened it. */
export type Layer =
  | { screen: 'edit'; kind: RoutineKind; fromNewPerson?: boolean }
  | { screen: 'newPerson'; kind: RoutineKind }
  | { screen: 'sheet' }

export interface Layers {
  /** The open layers, bottom first. */
  stack: Layer[]
  /** Opens a layer on top and gives it a history entry. */
  open: (layer: Layer) => void
  /** Closes the top `count` layers from the UI and removes their history entries. */
  close: (count?: number) => void
  closeAll: () => void
}

/** The stack without its top `count` layers. The editing screen that a new-person screen
 * leaves behind knows where it came back from. */
function without(stack: Layer[], count: number): Layer[] {
  const closed = stack.slice(stack.length - count)
  const rest = stack.slice(0, stack.length - count)
  const below = rest.at(-1)
  if (below?.screen === 'edit' && closed.some((layer) => layer.screen === 'newPerson')) {
    return [...rest.slice(0, -1), { ...below, fromNewPerson: true }]
  }
  return rest
}

/** The layers as one piece of state, mirrored in the browser history: the system back button
 * closes the top layer only. Nothing is read back from the history, so a reload starts with no
 * layer open. */
export function useLayers(history: HistoryPort): Layers {
  const [stack, setStack] = useState<Layer[]>([])
  // The stack as it is now, for handlers that run between renders.
  const latest = useRef<Layer[]>([])
  const apply = (next: Layer[]) => {
    latest.current = next
    setStack(next)
  }

  useEffect(() => {
    const unsubscribe = history.onBack(() => {
      if (latest.current.length > 0) apply(without(latest.current, 1))
    })
    return () => {
      unsubscribe()
      // The app is torn down with layers open ("Börja om" in the preview): their entries go.
      history.drop(latest.current.length)
      latest.current = []
    }
  }, [history])

  const close = (count = 1) => {
    const closed = Math.min(count, latest.current.length)
    if (closed <= 0) return
    history.drop(closed)
    apply(without(latest.current, closed))
  }

  return {
    stack,
    open(layer) {
      history.push(layer.screen)
      apply([...latest.current, layer])
    },
    close,
    closeAll() {
      close(latest.current.length)
    },
  }
}

/** The one sheet layer, for the screen that shows a sheet. */
export interface SheetLayer {
  /** True while the sheet's layer is open; false again after the back button closed it. */
  open: boolean
  show: () => void
  hide: () => void
}

export const SheetLayerContext = createContext<SheetLayer>({
  open: false,
  show: () => undefined,
  hide: () => undefined,
})

export function useSheetLayer(): SheetLayer {
  return useContext(SheetLayerContext)
}
