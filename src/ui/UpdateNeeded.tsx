import { RELOAD_LABEL, UPDATE_NEEDED_TEXT } from '@/domain/copy'
import { Button } from './primitives/button'

/** The stored routines come from a newer version of the app than this one. Nothing shown here
 * could be saved, so there is one thing to do: load the new version. */
export function UpdateNeeded() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 p-6 text-center">
      <p aria-hidden="true" className="text-6xl">
        🌱
      </p>
      <h1 className="text-2xl font-bold text-balance">{UPDATE_NEEDED_TEXT}</h1>
      <Button
        size="touch"
        onClick={() => {
          window.location.reload()
        }}
      >
        {RELOAD_LABEL}
      </Button>
    </main>
  )
}
