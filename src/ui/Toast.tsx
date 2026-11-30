import { useEffect, useRef, useState } from 'react'
import { UNDO_LABEL } from '@/domain/copy'
import { Button } from './primitives/button'
import type { ToastMessage } from './toast-context'

const TOAST_MS = 5000

/** The latest action that can be undone ("Borttaget", "Kopierat"), at the bottom of the screen
 * for five seconds, and for as long as it has focus. A polite live region that stays mounted,
 * so the text is announced when it appears. */
export function Toast({ toast, onDismiss }: { toast: ToastMessage | null; onDismiss: () => void }) {
  return (
    // The live region stays mounted so that the text is announced when it appears; it only
    // counts as a status while it holds one.
    <div
      role={toast === null ? undefined : 'status'}
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 p-4"
    >
      {toast !== null && <ToastBody key={toast.id} toast={toast} onDismiss={onDismiss} />}
    </div>
  )
}

function ToastBody({ toast, onDismiss }: { toast: ToastMessage; onDismiss: () => void }) {
  const body = useRef<HTMLDivElement>(null)
  // True once the five seconds have passed while focus kept the toast on screen.
  const [expired, setExpired] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => {
      if (body.current?.contains(document.activeElement) === true) setExpired(true)
      else onDismiss()
    }, TOAST_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [onDismiss])

  return (
    <div
      ref={body}
      onBlur={(event) => {
        if (expired && !event.currentTarget.contains(event.relatedTarget)) onDismiss()
      }}
      className="pointer-events-auto mx-auto flex max-w-md items-center gap-3 rounded-xl bg-foreground py-2 pr-2 pl-4 text-background shadow-card"
    >
      <p className="flex-1">{toast.text}</p>
      <Button
        variant="secondary"
        size="touch"
        onClick={() => {
          toast.undo()
          onDismiss()
        }}
      >
        {UNDO_LABEL}
      </Button>
    </div>
  )
}
