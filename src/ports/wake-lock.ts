/** Keeps the screen on while a routine is open. Never throws. */
export interface WakeLockPort {
  /** Asks for the screen to stay on. Does nothing while the lock is held or on its way. */
  request(): void
  /** Lets the screen turn off again. */
  release(): void
}

function ignore(): void {
  // A lock that cannot be taken or released changes nothing else in the app.
}

/** The Screen Wake Lock API behind the port. `api` is undefined when the browser lacks it. */
export function createWakeLock(api: WakeLock | undefined): WakeLockPort {
  let wanted = false
  let pending = false
  let sentinel: WakeLockSentinel | null = null
  return {
    request() {
      wanted = true
      if (api === undefined || pending || sentinel !== null) return
      pending = true
      try {
        api.request('screen').then(
          (granted) => {
            pending = false
            // Released while the request was on its way.
            if (!wanted) {
              granted.release().catch(ignore)
              return
            }
            sentinel = granted
            // The browser may drop the lock by itself (low battery): allow a new request.
            try {
              granted.addEventListener('release', () => {
                if (sentinel === granted) sentinel = null
              })
            } catch {
              ignore()
            }
          },
          () => {
            pending = false
          },
        )
      } catch {
        pending = false
      }
    },
    release() {
      wanted = false
      if (sentinel === null) return
      const held = sentinel
      sentinel = null
      try {
        held.release().catch(ignore)
      } catch {
        ignore()
      }
    },
  }
}

/** The app's wake lock: the browser's when it has one. */
export function createBrowserWakeLock(): WakeLockPort {
  return createWakeLock('wakeLock' in navigator ? navigator.wakeLock : undefined)
}
