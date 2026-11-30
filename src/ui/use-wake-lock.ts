import { useEffect } from 'react'
import type { WakeLockPort } from '@/ports/wake-lock'

/** Holds the screen wake lock while `wanted` is true and lets go of it otherwise. */
export function useWakeLock(wakeLock: WakeLockPort, wanted: boolean): void {
  useEffect(() => {
    if (!wanted) return
    wakeLock.request()
    return () => {
      wakeLock.release()
    }
  }, [wakeLock, wanted])
}
