import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Ref } from 'react'
import { activeDaysText, moveLabel } from '@/domain/copy'
import { WEEKDAYS, type Step } from '@/domain/model'
import { cn } from '@/lib/utils'
import { StepGlyph } from '../StepGlyph'

/** One step in the editing list. Pressing the row opens its sheet; the handle on the right
 * moves it (drag, or Space and the arrow keys). */
export function StepRow({
  step,
  buttonRef,
  onOpen,
}: {
  step: Step
  buttonRef: Ref<HTMLButtonElement>
  onOpen: () => void
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: step.id, attributes: { roleDescription: 'flyttbart steg' } })
  return (
    <li
      ref={setNodeRef}
      // Set through the DOM by React, which the CSP allows (no style attribute in markup).
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        // select-none: a drag must not select the texts it passes over.
        'flex items-center rounded-xl bg-card text-card-foreground select-none',
        isDragging && 'relative z-10 shadow-card',
      )}
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={onOpen}
        className="flex min-h-touch flex-1 items-center gap-3 rounded-xl py-row pr-2 pl-4 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring"
      >
        <StepGlyph step={step} />
        <span className="flex flex-1 flex-col gap-1">
          {step.text}
          <WeekdayDots days={step.days} />
        </span>
        <span className="text-sm text-muted-foreground">{step.minutes} min</span>
      </button>
      <button
        ref={setActivatorNodeRef}
        type="button"
        {...attributes}
        {...listeners}
        aria-label={moveLabel(step.text)}
        // touch-none: a touch on the handle drags the row; anywhere else it scrolls the list.
        className="flex size-touch shrink-0 cursor-grab touch-none items-center justify-center rounded-xl text-2xl text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring"
      >
        <span aria-hidden="true">≡</span>
      </button>
    </li>
  )
}

/** Seven small dots, filled for the days the step is active, with the days in words for
 * assistive technology. */
function WeekdayDots({ days }: { days: boolean[] }) {
  return (
    <span role="img" aria-label={activeDaysText(days)} className="flex gap-1.5">
      {WEEKDAYS.map((weekday) => (
        <span
          key={weekday}
          className={cn(
            'size-2.5 rounded-full border-2 border-muted-foreground',
            days[weekday] === true && 'bg-muted-foreground',
          )}
        />
      ))}
    </span>
  )
}
