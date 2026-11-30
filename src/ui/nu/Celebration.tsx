import { useEffect, useRef, useState } from 'react'
import { celebrationArt } from '@/domain/art'
import { ALL_DONE_TEXT } from '@/domain/copy'
import type { RoutineKind } from '@/domain/model'
import { artUrl, useArt } from '../art-context'
import { Picture } from '../Picture'

const ART_SIZE = 160

const CONFETTI_MS = 2000
const CONFETTI_PIECES = 16

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/** A short burst right after the last check-off. Decorative: hidden from assistive technology
 * and skipped entirely when the user prefers reduced motion. */
function Confetti() {
  const [visible, setVisible] = useState(() => !prefersReducedMotion())
  useEffect(() => {
    const timer = setTimeout(() => {
      setVisible(false)
    }, CONFETTI_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [])
  if (!visible) return null
  return (
    // Hidden from assistive technology by the wrapper; the inner element keeps a name so that
    // tests can find it by role.
    // `contents`: the wrapper is no flex item, so no gap comes and goes with the confetti.
    <div aria-hidden="true" className="contents">
      <div role="img" aria-label="Konfetti" className="confetti">
        {Array.from({ length: CONFETTI_PIECES }, (_, index) => (
          <span key={index} />
        ))}
      </div>
    </div>
  )
}

/** Replaces the timer and the Nu card when every step is checked. `justFinished` is true only
 * when the last step was checked a moment ago in this view. */
export function Celebration({ kind, justFinished }: { kind: RoutineKind; justFinished: boolean }) {
  const art = celebrationArt(kind, useArt())
  // The animation belongs to the confetti: only right after the last check-off, and never
  // with reduced motion. When it ends, or in every other case, the still is shown.
  const [playing, setPlaying] = useState(() => justFinished && !prefersReducedMotion())
  const heading = useRef<HTMLHeadingElement>(null)
  // "Allt klart!" + "Bra jobbat 🌟"
  const [first, ...rest] = ALL_DONE_TEXT.split(/(?<=!) /)
  useEffect(() => {
    if (justFinished) heading.current?.focus()
  }, [justFinished])
  return (
    <section className="relative flex flex-col items-center gap-4 rounded-3xl bg-accent p-card text-center text-accent-foreground">
      {justFinished && <Confetti />}
      {art === null ? (
        <p aria-hidden="true" className="text-celebration leading-none">
          🎉
        </p>
      ) : playing && art.video !== null ? (
        <video
          src={artUrl(art.video)}
          poster={artUrl(art.still)}
          width={ART_SIZE}
          height={ART_SIZE}
          autoPlay
          muted
          playsInline
          disablePictureInPicture
          aria-hidden="true"
          onEnded={() => {
            setPlaying(false)
          }}
          onError={() => {
            setPlaying(false)
          }}
        />
      ) : (
        <Picture name={art.still} size={ART_SIZE} />
      )}
      <h2
        ref={heading}
        tabIndex={-1}
        className="text-nu leading-tight font-bold text-balance outline-none"
      >
        {/* One sentence per line, so that it never wraps with a lonely last word. */}
        <span className="block">{first}</span> <span className="block">{rest.join(' ')}</span>
      </h2>
    </section>
  )
}
