import { Check, Minus, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { DONE_LABEL, REMOVE_LABEL, WEEKDAY_LETTER, WEEKDAY_NAME } from '@/domain/copy'
import { replaceEmoji, validateEmoji, validateMinutes, validateText } from '@/domain/edit'
import {
  MINUTES_MAX,
  MINUTES_MIN,
  WEEKDAYS,
  type Step,
  type StepPatch,
  type Weekday,
} from '@/domain/model'
import { Button } from '../primitives/button'
import { Field } from './Field'
import { useDraftField } from './use-draft-field'

const QUICK_MINUTES = [2, 5, 10, 15]

const toggleClass =
  'flex min-h-touch min-w-touch items-center justify-center gap-1 rounded-lg border-2 border-border bg-background text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:font-bold aria-pressed:text-primary-foreground'

/** "M T O T F L S": which weekdays the step is active. A change is saved at once; the last
 * active day stays on. */
function WeekdayToggles({
  days,
  onToggleDay,
}: {
  days: boolean[]
  onToggleDay: (weekday: Weekday) => string | null
}) {
  const [message, setMessage] = useState<string | null>(null)
  return (
    <div role="group" aria-label="Dagar" className="flex flex-col gap-1">
      <p aria-hidden="true" className="text-sm text-muted-foreground">
        Dagar
      </p>
      {/* Four and three: seven 48 px targets do not fit on one line at 360 px. */}
      <div className="grid grid-cols-4 gap-2">
        {WEEKDAYS.map((weekday) => (
          <button
            key={weekday}
            type="button"
            aria-label={WEEKDAY_NAME[weekday]}
            aria-pressed={days[weekday] === true}
            onClick={() => {
              setMessage(onToggleDay(weekday))
            }}
            className={toggleClass}
          >
            {/* A check as well as the fill, so the state does not rest on colour alone. */}
            {days[weekday] === true && <Check aria-hidden="true" className="size-4" />}
            {WEEKDAY_LETTER[weekday]}
          </button>
        ))}
      </div>
      {message !== null && (
        <p role="status" className="text-sm font-bold text-destructive">
          {message}
        </p>
      )}
    </div>
  )
}

/** The content of the sheet "Ändra steg": every valid change is saved as it is made. Without
 * `onToggleDay` (a temporary step) there are no weekday buttons. */
export function StepSheet({
  step,
  focusText,
  onChange,
  onToggleDay,
  onRemove,
  onDone,
}: {
  step: Step
  /** Put the cursor in the text field, with the text selected (a step that was just added). */
  focusText: boolean
  onChange: (patch: StepPatch) => void
  /** Turns a weekday on or off; returns the message when that is not allowed, otherwise null. */
  onToggleDay?: (weekday: Weekday) => string | null
  onRemove: () => void
  onDone: () => void
}) {
  const emoji = useDraftField(step.emoji, validateEmoji, (value) => {
    onChange({ emoji: value })
  })
  const text = useDraftField(step.text, validateText, (value) => {
    onChange({ text: value })
  })
  const minutes = useDraftField(String(step.minutes), validateMinutes, (value) => {
    onChange({ minutes: value })
  })
  const textInput = useRef<HTMLInputElement>(null)
  useEffect(() => {
    // Selected, so that typing replaces the placeholder text of a new step.
    if (!focusText) return
    textInput.current?.focus()
    textInput.current?.select()
  }, [focusText])

  const setMinutes = (value: number) => {
    minutes.blur()
    onChange({ minutes: value })
  }

  return (
    <>
      <div className="flex gap-3">
        <Field
          label="Emoji"
          // A newly picked emoji replaces the old one; nobody deletes first.
          field={{
            ...emoji,
            change: (input) => {
              emoji.change(replaceEmoji(emoji.value, input))
            },
          }}
          type="text"
          autoComplete="off"
          className="w-20"
        />
        <Field
          ref={textInput}
          label="Text"
          field={text}
          type="text"
          autoComplete="off"
          className="flex-1"
        />
      </div>
      <Field
        label="Minuter"
        field={minutes}
        type="number"
        inputMode="numeric"
        min={MINUTES_MIN}
        max={MINUTES_MAX}
        before={
          <Button
            variant="secondary"
            size="icon-touch"
            aria-label="Minska minuter"
            disabled={step.minutes <= MINUTES_MIN}
            onClick={() => {
              setMinutes(step.minutes - 1)
            }}
          >
            <Minus aria-hidden="true" className="size-5" />
          </Button>
        }
        after={
          <Button
            variant="secondary"
            size="icon-touch"
            aria-label="Öka minuter"
            disabled={step.minutes >= MINUTES_MAX}
            onClick={() => {
              setMinutes(step.minutes + 1)
            }}
          >
            <Plus aria-hidden="true" className="size-5" />
          </Button>
        }
      />
      <div role="group" aria-label="Snabbval" className="grid grid-cols-4 gap-2">
        {QUICK_MINUTES.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={step.minutes === value}
            onClick={() => {
              setMinutes(value)
            }}
            className={toggleClass}
          >
            {value} min
          </button>
        ))}
      </div>
      {onToggleDay && <WeekdayToggles days={step.days} onToggleDay={onToggleDay} />}
      {/* Sticky: still reachable when the keyboard makes the sheet scroll. */}
      <div className="sticky bottom-0 flex justify-between gap-3 bg-background py-2">
        <Button variant="destructive" size="touch" onClick={onRemove}>
          {REMOVE_LABEL}
        </Button>
        <Button size="touch" onClick={onDone}>
          {DONE_LABEL}
        </Button>
      </div>
    </>
  )
}
