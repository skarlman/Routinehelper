import { describe, expect, it, vi } from 'vitest'
import { createBrowserHistory } from './history'

/** A stand-in for `window` after a reload: the current entry may still carry a layer state
 * from before it. The test fires popstate itself. */
function aWindow(state: unknown) {
  const listeners = new Set<(event: { state: unknown }) => void>()
  const history = {
    state,
    pushState: vi.fn((next: unknown) => {
      history.state = next
    }),
    replaceState: vi.fn((next: unknown) => {
      history.state = next
    }),
    back: vi.fn(),
    go: vi.fn(),
  }
  const win = {
    history,
    addEventListener: (type: string, listener: (event: { state: unknown }) => void) => {
      if (type === 'popstate') listeners.add(listener)
    },
    removeEventListener: () => undefined,
  }
  return {
    win: win as unknown as Window,
    history,
    popstate(next: unknown) {
      history.state = next
      for (const listener of [...listeners]) listener({ state: next })
    },
  }
}

describe('starting on an entry left from before a reload (60, review)', () => {
  it('clears the layer state of the entry the page starts on, without a URL', () => {
    const { win, history } = aWindow({ rutinLayer: 'sheet', depth: 2 })

    createBrowserHistory(win)

    expect(history.replaceState).toHaveBeenCalledWith(null, '')
  })

  it('leaves an entry without layer state alone', () => {
    const { win, history } = aWindow(null)

    createBrowserHistory(win)

    expect(history.replaceState).not.toHaveBeenCalled()
  })

  it('closes a layer opened after the reload when back lands on the entry the page started on', () => {
    const { win, history, popstate } = aWindow({ rutinLayer: 'edit', depth: 1 })
    const port = createBrowserHistory(win)
    const listener = vi.fn()
    port.onBack(listener)
    const started = history.state
    port.push('edit')

    // The browser goes back to the entry the page started on, with the state it holds now.
    popstate(started)

    expect(listener).toHaveBeenCalledTimes(1)
    expect(history.back).not.toHaveBeenCalled()
  })
})
