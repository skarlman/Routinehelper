import { useEffect, useState } from 'react'
import type { Clock } from '@/ports/clock'

const MINUTE_MS = 60_000

/** Re-renders the calling component at every minute boundary of `clock` and when the tab
 * becomes visible again, so that a phone that wakes up shows the right routine at once. */
export function useMinuteTick(clock: Clock): void {
  const [, setTick] = useState(0)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const refresh = () => {
      setTick((tick) => tick + 1)
    }
    const schedule = () => {
      const untilNextMinute = MINUTE_MS - (clock.now().getTime() % MINUTE_MS)
      timer = setTimeout(() => {
        refresh()
        schedule()
      }, untilNextMinute)
    }
    const onVisibilityChange = () => {
      clearTimeout(timer)
      refresh()
      schedule()
    }
    schedule()
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [clock])
}
