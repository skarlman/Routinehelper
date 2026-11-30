import { useId, type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import type { DraftField } from './use-draft-field'

const inputClass =
  'min-h-touch w-full min-w-touch rounded-lg border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/30'

/** A labelled input bound to a draft field, with its "what is allowed" message linked to it. */
export function Field({
  label,
  field,
  className,
  before,
  after,
  description,
  inline = false,
  prominent = false,
  ...input
}: {
  label: ReactNode
  field: DraftField
  /** Label and input side by side (the weekday rows) instead of stacked. */
  inline?: boolean
  /** The label is the screen's question (welcome screen), not a quiet caption. */
  prominent?: boolean
  before?: ReactNode
  after?: ReactNode
  /** A note under the input that describes it (not an error), linked with aria-describedby. */
  description?: ReactNode
} & Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'onBlur' | 'id'>) {
  const id = useId()
  const messageId = `${id}-message`
  const descriptionId = `${id}-description`
  // The note belongs to the stored value: while the draft is invalid only the message shows.
  const hasDescription = description !== undefined && description !== null && field.error === null
  const describedBy = [field.error !== null && messageId, hasDescription && descriptionId]
    .filter((part) => part !== false)
    .join(' ')
  return (
    <div
      className={cn(
        inline ? 'grid grid-cols-2 items-center gap-x-3 gap-y-1' : 'flex flex-col gap-1',
        className,
      )}
    >
      <label
        htmlFor={id}
        className={inline || prominent ? 'text-base' : 'text-sm text-muted-foreground'}
      >
        {label}
      </label>
      <div className="flex items-center gap-2">
        {before}
        <input
          {...input}
          id={id}
          value={field.value}
          aria-invalid={field.error !== null}
          aria-describedby={describedBy === '' ? undefined : describedBy}
          onChange={(event) => {
            field.change(event.target.value)
          }}
          onBlur={field.blur}
          className={inputClass}
        />
        {after}
      </div>
      {/* The prominent field keeps the message's line free, so that nothing below it moves
          when the message appears. */}
      {(field.error !== null || prominent) && (
        <p
          id={messageId}
          className={cn(
            'text-sm font-bold text-destructive',
            inline && 'col-span-2',
            prominent && 'min-h-5',
          )}
        >
          {field.error}
        </p>
      )}
      {hasDescription && (
        <div id={descriptionId} className={cn(inline && 'col-span-2')}>
          {description}
        </div>
      )}
    </div>
  )
}
