import { useState } from 'react'
import type { Validation } from '@/domain/edit'

export interface DraftField {
  /** What the input shows: the user's draft while it differs from the stored value. */
  value: string
  /** What is allowed, while the draft is invalid. */
  error: string | null
  change: (input: string) => void
  blur: () => void
}

/** An input that saves every valid change at once. An invalid draft is not saved: the field
 * says what is allowed. When the field loses focus while invalid, the edit is undone: the value
 * from before the user started typing is saved again and shown, so that a half-typed value
 * ("9" on the way to "90", a text cut at the limit) is never left behind. */
export function useDraftField<T>(
  stored: string,
  validate: (input: string) => Validation<T>,
  save: (value: T) => void,
): DraftField {
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // The stored value when the current edit began; null while the user is not editing.
  const [before, setBefore] = useState<string | null>(null)
  return {
    value: draft ?? stored,
    error,
    change(input) {
      if (before === null) setBefore(stored)
      setDraft(input)
      const result = validate(input)
      if (result.ok) {
        setError(null)
        save(result.value)
      } else {
        setError(result.message)
      }
    },
    blur() {
      if (error !== null && before !== null) {
        const original = validate(before)
        if (original.ok) save(original.value)
      }
      setDraft(null)
      setError(null)
      setBefore(null)
    },
  }
}
