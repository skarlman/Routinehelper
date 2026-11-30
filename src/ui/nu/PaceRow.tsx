import { paceArt, textBesidePicture } from '@/domain/art'
import { PACE_LABEL, PACE_TEXT } from '@/domain/copy'
import type { Pace } from '@/domain/pace'
import { useArt } from '../art-context'
import { Picture } from '../Picture'

/** Under the timer: a small picture and one friendly line about whether what is left fits.
 * A polite status region that stays mounted, so a change of state is announced once and the
 * minutes in between announce nothing. One height in both states: nothing below it moves. */
export function PaceRow({ pace }: { pace: Pace }) {
  const art = paceArt(pace, useArt())
  const text = PACE_TEXT[pace]
  const words = textBesidePicture(text)
  return (
    <p role="status" aria-label={PACE_LABEL} className="flex h-10 items-center justify-center">
      <span className="flex items-center gap-2 text-lg">
        {/* A new element per state, so that the picture fades in softly when the state changes.
            The words change at once: text that is half faded in is hard to read. */}
        {art !== null && (
          <span key={pace} className="motion-safe:animate-pace-in">
            <Picture name={art} size={40} />
          </span>
        )}
        {words}
        {art === null && ' '}
        {/* Without a picture the line keeps its emoji, as decoration only. */}
        {art === null && <span aria-hidden="true">{text.slice(words.length).trim()}</span>}
      </span>
    </p>
  )
}
