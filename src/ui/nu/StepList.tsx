import { Check, X } from 'lucide-react'
import { ONLY_TODAY_TAG, removeLabel } from '@/domain/copy'
import type { StepView } from '@/domain/screen'
import { cn } from '@/lib/utils'
import { StepGlyph } from '../StepGlyph'

/** The other steps of today, in stored order. A row is one big checkbox: press to check, press
 * again to undo. Checked rows stay in place, toned down. A temporary step ("bara idag") says so
 * and can be removed. */
export function StepList({
  steps,
  onToggle,
  onRemove,
}: {
  steps: StepView[]
  onToggle: (stepId: string) => void
  /** Removes a temporary step. */
  onRemove: (stepId: string) => void
}) {
  return (
    <ul className="flex flex-col gap-2">
      {steps.map(({ step, checked, temporary }) => (
        <li
          key={step.id}
          className={cn(
            'relative flex items-center rounded-xl',
            !temporary && 'pr-4',
            checked ? 'bg-muted text-muted-foreground' : 'bg-card text-card-foreground',
          )}
        >
          <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            onClick={() => {
              onToggle(step.id)
            }}
            // The pseudo-element stretches the tap target over the whole row.
            className="flex min-h-touch flex-1 items-center gap-3 rounded-xl py-row pr-3 pl-4 text-left outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring"
          >
            <StepGlyph step={step} />
            <span className="flex flex-1 flex-col">
              {step.text}
              {temporary && <span className="text-sm text-muted-foreground">{ONLY_TODAY_TAG}</span>}
            </span>
          </button>
          {checked ? (
            <Check aria-hidden="true" className="size-5" />
          ) : (
            <span className="text-sm text-muted-foreground">{step.minutes} min</span>
          )}
          {temporary && (
            <button
              type="button"
              aria-label={removeLabel(step.text)}
              onClick={() => {
                onRemove(step.id)
              }}
              // Above the row's stretched tap target.
              className="relative z-10 flex size-touch shrink-0 items-center justify-center rounded-xl text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}
