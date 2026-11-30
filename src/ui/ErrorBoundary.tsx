import { Component, type ReactNode } from 'react'
import { Button } from './primitives/button'

interface Props {
  children: ReactNode
}

/** Calm recovery from an unexpected error. Never shows the error itself. */
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 p-6 text-center">
        <p aria-hidden="true" className="text-6xl">
          🌿
        </p>
        <h1 className="text-2xl font-bold">Något gick snett</h1>
        <Button
          size="touch"
          onClick={() => {
            window.location.reload()
          }}
        >
          Ladda om
        </Button>
      </main>
    )
  }
}
