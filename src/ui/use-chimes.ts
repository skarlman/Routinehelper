import { useEffect } from 'react'
import { decideChime } from '@/domain/chimes'
import { sessionFor } from '@/domain/session'
import { occurrenceSteps } from '@/domain/today'
import { activeOccurrence } from '@/domain/windows'
import type { Clock } from '@/ports/clock'
import type { SoundPort } from '@/ports/sound'
import type { AppStore } from './app-store'

/** Evaluates the chime decision after every render of the calling component: at the start, on
 * each minute tick, when the page becomes visible and after any change (a transport switch).
 * Never while the page is hidden. What was decided is recorded in the session whether or not a
 * sound is heard, so that a later tap never sets off an old chime. */
export function useChimes(store: AppStore, clock: Clock, sound: SoundPort): void {
  useEffect(() => {
    if (document.visibilityState !== 'visible') return
    // Read from the store, not from the render: the effect may run twice for one render.
    const { current, soundOn } = store.getState()
    if (current === null) return
    const now = clock.now()
    const occurrence = activeOccurrence(current.data, now, current.session)
    if (occurrence === null) return
    // A session of another occurrence is dropped by the app once no layer is open; until then
    // it is not replaced (an end time edited while the old window is still open).
    if (current.session !== null && current.session.key !== occurrence.sessionKey) return
    const session = sessionFor(current.session, occurrence)
    const decision = decideChime({
      steps: occurrenceSteps(current.data, occurrence, session),
      checked: session.checked,
      chimed: session.chimed,
      end: occurrence.end,
      now,
    })
    if (decision.chimed === session.chimed) return
    store.recordChimes(occurrence, decision.chimed)
    if (soundOn && decision.play !== null) sound.play(decision.play)
  })
}

/** Events that give the page user activation in Chrome. A touch `pointerdown` does not, so
 * the release of a touch is what unlocks audio on a phone. */
const ACTIVATION_EVENTS = ['pointerup', 'touchend', 'click', 'keydown'] as const

/** Unlocks the sound on presses anywhere: browsers keep audio locked until a user gesture.
 * Listens for as long as the app runs, since a press may come too early to count; unlocking
 * a running context does nothing. */
export function useUnlockSound(sound: SoundPort): void {
  useEffect(() => {
    const unlock = () => {
      void sound.unlock()
    }
    for (const type of ACTIVATION_EVENTS) document.addEventListener(type, unlock)
    return () => {
      for (const type of ACTIVATION_EVENTS) document.removeEventListener(type, unlock)
    }
  }, [sound])
}
