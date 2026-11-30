import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'

/** A modal bottom sheet. A plain component on purpose: the Radix dialog injects a <style> tag,
 * which the strict CSP blocks. Focus moves into the sheet and stays there, Escape and a press
 * outside close it, the page behind is inert, and focus returns to the control that opened it.
 * The sheet stays mounted while its content changes ("Eget steg" → "Ändra steg"). */
export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const titleId = useId()
  const layer = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const opener = useRef<Element | null>(null)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })

  // Before the content's own effects can move focus: remember what had it.
  useLayoutEffect(() => {
    opener.current = document.activeElement
  }, [])

  useEffect(() => {
    const own = layer.current
    const behind = [...document.body.children].filter(
      (element) => element !== own && !element.hasAttribute('inert'),
    )
    for (const element of behind) element.setAttribute('inert', '')
    if (panel.current?.contains(document.activeElement) !== true) panel.current?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close.current()
      if (event.key !== 'Tab' || panel.current === null) return
      // Tab and Shift+Tab wrap around inside the sheet.
      const focusable = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)]
      const first = focusable[0]
      const last = focusable.at(-1)
      const active = document.activeElement
      if (first === undefined || last === undefined) {
        event.preventDefault()
      } else if (!panel.current.contains(active)) {
        event.preventDefault()
        first.focus()
      } else if (event.shiftKey && (active === first || active === panel.current)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }
    // In the capture phase: the press that opened the sheet is past it and cannot close it.
    const onClick = (event: MouseEvent) => {
      if (event.target instanceof Node && panel.current?.contains(event.target) !== true) {
        close.current()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('click', onClick, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('click', onClick, true)
      for (const element of behind) element.removeAttribute('inert')
      const target = opener.current
      if (target instanceof HTMLElement && target.isConnected) target.focus()
    }
  }, [])

  return createPortal(
    <div ref={layer} className="fixed inset-0 z-50 flex flex-col justify-end bg-foreground/40">
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="mx-auto flex max-h-[90dvh] w-full max-w-md flex-col gap-4 overflow-y-auto overscroll-contain rounded-t-3xl bg-background p-4 pb-6 text-foreground shadow-card outline-none"
      >
        <h2 id={titleId} className="text-lg font-bold">
          {title}
        </h2>
        {children}
      </div>
    </div>,
    document.body,
  )
}
