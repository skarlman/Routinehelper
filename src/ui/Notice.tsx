import { Button } from './primitives/button'

/** A calm one-time message at the top of the screen with an "OK" button: storage rejected a
 * write, or stored routines could not be read. An empty `text` shows nothing. */
export function Notice({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  const visible = text !== ''
  return (
    <div
      className={
        visible
          ? 'mx-auto flex max-w-md items-center gap-3 bg-accent p-4 text-accent-foreground'
          : ''
      }
    >
      {/* The live region stays mounted so that the text is announced when it appears. */}
      <p role="status" className="flex-1 text-sm">
        {text}
      </p>
      {visible && (
        <Button variant="outline" size="touch" onClick={onDismiss}>
          OK
        </Button>
      )}
    </div>
  )
}
