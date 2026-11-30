import { CATALOG } from '@/catalog'
import { stepArt } from '@/domain/art'
import type { Step } from '@/domain/model'
import { useArt } from './art-context'
import { Picture } from './Picture'

/** A step's picture in a list row, or its emoji when it has none. Decorative: the text is
 * next to it. */
export function StepGlyph({ step }: { step: Step }) {
  const art = stepArt(step, CATALOG, useArt())
  if (art !== null) return <Picture name={art} size={32} />
  return (
    <span aria-hidden="true" className="text-2xl">
      {step.emoji}
    </span>
  )
}
