import { CATALOG } from '@/catalog'
import { stepArt } from '@/domain/art'
import { NU_SHORT_MARK, ONLY_TODAY_TAG } from '@/domain/copy'
import type { Step } from '@/domain/model'
import { useArt } from '../art-context'
import { Picture } from '../Picture'
import { Button } from '../primitives/button'

/** The one thing to do right now. A live region, so the next step is announced. */
export function NuCard({
  step,
  temporary,
  time,
  onDone,
}: {
  step: Step
  /** A temporary step of this occurrence: the card says "bara idag". */
  temporary: boolean
  /** "5 min · klar senast 07:12", see `nuTimeText`. */
  time: string
  onDone: () => void
}) {
  const art = stepArt(step, CATALOG, useArt())
  // The leaf is decoration: the minutes after it say the same to a screen reader.
  const short = time.startsWith(NU_SHORT_MARK)
  return (
    <section
      aria-label="Nu"
      aria-live="polite"
      className="flex flex-col items-center gap-4 rounded-3xl bg-card p-card text-center text-card-foreground shadow-card"
    >
      {/* One paragraph of one height either way: the picture stands where the emoji stood,
          and the card does not change size between steps with and without a picture. */}
      <p aria-hidden="true" className="grid h-30 place-items-center text-nu-emoji leading-none">
        {art === null ? step.emoji : <Picture name={art} size={120} />}
      </p>
      {/* Room for two lines always, so that "Klart" does not move between steps. */}
      <p className="nu-title text-nu leading-tight font-bold text-balance">{step.text}</p>
      {temporary && <p className="text-sm text-muted-foreground">{ONLY_TODAY_TAG}</p>}
      {/* Not announced: the minutes can change every minute. */}
      <p aria-live="off" className="text-muted-foreground">
        {short ? (
          <>
            <span aria-hidden="true">{NU_SHORT_MARK}</span>
            {time.slice(NU_SHORT_MARK.length)}
          </>
        ) : (
          time
        )}
      </p>
      <Button size="primary" className="w-full" onClick={onDone}>
        Klart ✓
      </Button>
    </section>
  )
}
