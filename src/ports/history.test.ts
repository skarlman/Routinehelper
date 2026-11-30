import { describe, expect, it, vi } from 'vitest'
import { createBrowserHistory } from './history'

/** A small stand-in for `window` with just what the history port uses. The test decides when a
 * popstate fires and with which state; no real (asynchronous) jsdom history is involved. */
function aWindow() {
  const listeners = new Set<(event: { state: unknown }) => void>()
  const history = {
    state: null as unknown,
    pushState: vi.fn((state: unknown) => {
      history.state = state
    }),
    back: vi.fn(),
    go: vi.fn(),
  }
  const win = {
    history,
    addEventListener: vi.fn((type: string, listener: (event: { state: unknown }) => void) => {
      if (type === 'popstate') listeners.add(listener)
    }),
    removeEventListener: vi.fn((type: string, listener: (event: { state: unknown }) => void) => {
      if (type === 'popstate') listeners.delete(listener)
    }),
  }
  return {
    win,
    history,
    /** The browser went to the entry that holds `state` (back button, forward button, go). */
    popstate(state: unknown) {
      history.state = state
      for (const listener of [...listeners]) listener({ state })
    },
  }
}

function setup() {
  const fake = aWindow()
  const port = createBrowserHistory(fake.win as unknown as Window)
  const listener = vi.fn()
  port.onBack(listener)
  return { ...fake, port, listener }
}

const entry = (depth: number, layer = 'edit') => ({ rutinLayer: layer, depth })

describe('opening a layer (111)', () => {
  it('adds one history entry carrying the layer name and its depth, without a URL', () => {
    const { port, history } = setup()

    port.push('edit')

    expect(history.pushState).toHaveBeenCalledTimes(1)
    expect(history.pushState).toHaveBeenCalledWith({ rutinLayer: 'edit', depth: 1 }, '')
  })

  it('numbers the next layer one deeper', () => {
    const { port, history } = setup()

    port.push('edit')
    port.push('sheet')

    expect(history.pushState).toHaveBeenLastCalledWith({ rutinLayer: 'sheet', depth: 2 }, '')
  })
})

describe('the system back button (111)', () => {
  it('tells the listeners once when it closes the only layer', () => {
    const { port, listener, popstate } = setup()
    port.push('edit')

    popstate(null)

    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('tells the listeners once when it closes the top one of two layers', () => {
    const { port, listener, popstate } = setup()
    port.push('edit')
    port.push('sheet')

    popstate(entry(1, 'edit'))

    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('tells the listeners once per layer when it leaves two layers at once', () => {
    const { port, listener, popstate } = setup()
    port.push('edit')
    port.push('sheet')

    popstate(null)

    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('calls every listener once per closed layer', () => {
    const { port, listener, popstate } = setup()
    const other = vi.fn()
    port.onBack(other)
    port.push('edit')

    popstate(null)

    expect(listener).toHaveBeenCalledTimes(1)
    expect(other).toHaveBeenCalledTimes(1)
  })

  it('keeps count: a second layer closes after the first one did', () => {
    const { port, listener, popstate } = setup()
    port.push('edit')
    port.push('sheet')
    popstate(entry(1, 'edit'))

    popstate(null)

    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('does not call the listeners when no layer is open', () => {
    const { listener, popstate } = setup()

    popstate(null)

    expect(listener).not.toHaveBeenCalled()
  })

  it.each([
    { label: 'an unknown layer name', state: { rutinLayer: 'bogus', depth: 1 } },
    { label: 'a missing depth', state: { rutinLayer: 'edit' } },
    { label: 'a depth that is not a number', state: { rutinLayer: 'edit', depth: '1' } },
    { label: 'a string', state: 'edit' },
    { label: 'an empty object', state: {} },
  ])('treats a state with $label as the entry below every layer', ({ state }) => {
    const { port, listener, popstate } = setup()
    port.push('edit')
    port.push('sheet')

    popstate(state)

    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('stops calling a listener after it unsubscribed', () => {
    const fake = aWindow()
    const port = createBrowserHistory(fake.win as unknown as Window)
    const listener = vi.fn()
    const unsubscribe = port.onBack(listener)
    port.push('edit')

    unsubscribe()
    fake.popstate(null)

    expect(listener).not.toHaveBeenCalled()
  })
})

describe('closing layers in the UI (111)', () => {
  it('goes back as many entries as layers were closed', () => {
    const { port, history } = setup()
    port.push('edit')
    port.push('sheet')

    port.drop(2)

    expect(history.go).toHaveBeenCalledTimes(1)
    expect(history.go).toHaveBeenCalledWith(-2)
  })

  it('does not report the popstate that its own going back causes', () => {
    const { port, listener, popstate } = setup()
    port.push('edit')
    port.push('sheet')
    port.drop(1)

    popstate(entry(1, 'edit'))

    expect(listener).not.toHaveBeenCalled()
  })

  it('does not undo the popstate that its own going back causes', () => {
    const { port, history, popstate } = setup()
    port.push('edit')
    port.drop(1)

    popstate(null)

    expect(history.back).not.toHaveBeenCalled()
  })

  it('keeps count afterwards: the remaining layer is closed by the next back', () => {
    const { port, listener, popstate } = setup()
    port.push('edit')
    port.push('sheet')
    port.drop(1)
    popstate(entry(1, 'edit'))

    popstate(null)

    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('numbers a layer opened after a drop from the layers that are left', () => {
    const { port, history, popstate } = setup()
    port.push('edit')
    port.push('sheet')
    port.drop(1)
    popstate(entry(1, 'edit'))

    port.push('sheet')

    expect(history.pushState).toHaveBeenLastCalledWith({ rutinLayer: 'sheet', depth: 2 }, '')
  })
})

describe('entries that are not above the open layers (111)', () => {
  it('goes back again and calls no listener when the forward button reaches a closed layer', () => {
    const { port, listener, history, popstate } = setup()
    port.push('edit')
    popstate(null)
    expect(listener).toHaveBeenCalledTimes(1)

    popstate(entry(1))

    expect(listener).toHaveBeenCalledTimes(1)
    expect(history.back).toHaveBeenCalledTimes(1)
  })

  it('goes back again when a stale entry from before a reload is reached with no layer open', () => {
    const { listener, history, popstate } = setup()

    popstate(entry(2, 'sheet'))

    expect(listener).not.toHaveBeenCalled()
    expect(history.back).toHaveBeenCalledTimes(1)
  })

  it('goes back again when the entry is as deep as the layers that are open', () => {
    const { port, listener, history, popstate } = setup()
    port.push('edit')

    popstate(entry(1))

    expect(listener).not.toHaveBeenCalled()
    expect(history.back).toHaveBeenCalledTimes(1)
  })

  it('does not go back when a layer was closed normally', () => {
    const { port, history, popstate } = setup()
    port.push('edit')

    popstate(null)

    expect(history.back).not.toHaveBeenCalled()
  })
})
