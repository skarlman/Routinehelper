import { ArrowLeftRight } from 'lucide-react'
import type { Transport } from '@/domain/model'
import type { TransportView } from '@/domain/screen'
import { Button } from '../primitives/button'

/** Routine name and end time in words and, on mornings, today's transport: a button that
 * switches it for today when both times are set, otherwise plain text. */
export function Header({
  title,
  transport = null,
  onSwitchTransport,
}: {
  title: string
  transport?: TransportView | null
  onSwitchTransport?: (transport: Transport) => void
}) {
  return (
    <header className="flex flex-col items-start gap-2">
      <h1 className="text-lg font-bold">{title}</h1>
      {transport !== null &&
        (transport.switchLabel === null ? (
          <p>{transport.text}</p>
        ) : (
          <Button
            variant="secondary"
            size="touch"
            aria-label={transport.switchLabel}
            onClick={() => {
              onSwitchTransport?.(transport.other)
            }}
          >
            {transport.text}
            {/* Says that a press changes it; the accessible name already does. */}
            <ArrowLeftRight aria-hidden="true" className="size-4 text-muted-foreground" />
          </Button>
        ))}
    </header>
  )
}
