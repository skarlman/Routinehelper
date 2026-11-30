import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// Testing Library flushes pending work after each user-event action with a zero-delay timer,
// and only knows how to advance JEST's fake timers. Without this shim every `user.click()`
// under `vi.useFakeTimers()` waits forever. It is only consulted while fake timers are on.
Object.assign(globalThis, {
  jest: { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) },
})

afterEach(() => {
  cleanup()
})
