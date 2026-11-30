import { ChevronDown } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { exportFileName, exportText, IMPORT_MAX_BYTES, parseImport } from '@/domain/backup-file'
import {
  BACKUP_TITLE,
  EXPORT_LABEL,
  EXPORTED_TEXT,
  IMPORT_CONFIRM_NO,
  IMPORT_CONFIRM_TEXT,
  IMPORT_CONFIRM_YES,
  IMPORT_LABEL,
  IMPORT_NEWER_TEXT,
  IMPORT_TOO_LARGE_TEXT,
  IMPORT_UNREADABLE_TEXT,
  IMPORTED_TEXT,
} from '@/domain/copy'
import type { PersonData } from '@/domain/model'
import type { Clock } from '@/ports/clock'
import type { FilePort } from '@/ports/files'
import { Button } from '../primitives/button'

/** "Säkerhetskopia": a collapsed disclosure with export and import of the current person's
 * routines as a file. The file holds the routines only; an imported file is untrusted and
 * replaces the routines only after validation and a confirmation. */
export function Backup({
  data,
  clock,
  files,
  onImport,
}: {
  data: PersonData
  clock: Clock
  files: FilePort
  /** Replaces the current person's routines with validated ones from a file. */
  onImport: (data: PersonData) => void
}) {
  /** Validated routines from a chosen file, waiting for the user's confirmation. */
  const [pending, setPending] = useState<PersonData | null>(null)
  const [error, setError] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const reads = useRef(0)
  const input = useRef<HTMLInputElement>(null)
  const importButton = useRef<HTMLButtonElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  /** Where focus goes after the next render, so it is never left on a removed button. */
  const pendingFocus = useRef<'cancel' | 'import' | null>(null)

  useEffect(() => {
    const target = pendingFocus.current
    if (target === null) return
    pendingFocus.current = null
    if (target === 'cancel') cancelButton.current?.focus()
    else importButton.current?.focus()
  })

  function reset(): void {
    setError('')
    setAnnouncement('')
  }

  async function exportRoutines(): Promise<void> {
    reset()
    const outcome = await files.exportFile(exportFileName(clock.now()), exportText(data))
    // The share sheet speaks for itself; a download happens without anything to see.
    if (outcome === 'downloaded') setAnnouncement(EXPORTED_TEXT)
  }

  async function readFile(file: File): Promise<void> {
    reset()
    setPending(null)
    // A slow read of an earlier file must not replace the result of a later one.
    reads.current += 1
    const read = reads.current
    if (file.size > IMPORT_MAX_BYTES) {
      setError(IMPORT_TOO_LARGE_TEXT)
      return
    }
    const text = await files.readText(file)
    if (read !== reads.current) return
    const result: ReturnType<typeof parseImport> =
      text === null ? { ok: false, reason: 'unreadable' } : parseImport(text)
    if (!result.ok) {
      setError(result.reason === 'newer' ? IMPORT_NEWER_TEXT : IMPORT_UNREADABLE_TEXT)
      return
    }
    pendingFocus.current = 'cancel'
    setPending(result.data)
  }

  return (
    <details className="group flex flex-col">
      <summary className="flex min-h-touch cursor-pointer list-none items-center justify-between gap-3 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        <h3 className="text-lg font-bold">{BACKUP_TITLE}</h3>
        <ChevronDown
          aria-hidden="true"
          className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div className="flex flex-col gap-3 pt-3 pb-6">
        <div className="flex flex-wrap gap-3">
          <Button
            variant="secondary"
            size="touch"
            onClick={() => {
              void exportRoutines()
            }}
          >
            {EXPORT_LABEL}
          </Button>
          <Button
            ref={importButton}
            variant="secondary"
            size="touch"
            onClick={() => {
              input.current?.click()
            }}
          >
            {IMPORT_LABEL}
          </Button>
          <input
            ref={input}
            type="file"
            accept=".json,application/json"
            hidden
            tabIndex={-1}
            onChange={(event) => {
              const file = event.target.files?.[0]
              // Emptied so that choosing the same file again is a change.
              event.target.value = ''
              if (file !== undefined) void readFile(file)
            }}
          />
        </div>
        {pending !== null && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-card p-2 shadow-card">
            <p className="w-full px-2 py-1">{IMPORT_CONFIRM_TEXT}</p>
            <Button
              size="touch"
              onClick={() => {
                reset()
                onImport(pending)
                setPending(null)
                setAnnouncement(IMPORTED_TEXT)
                pendingFocus.current = 'import'
              }}
            >
              {IMPORT_CONFIRM_YES}
            </Button>
            <Button
              ref={cancelButton}
              variant="outline"
              size="touch"
              onClick={() => {
                setPending(null)
                pendingFocus.current = 'import'
              }}
            >
              {IMPORT_CONFIRM_NO}
            </Button>
          </div>
        )}
        {/* Both regions stay mounted so that their text is announced when it appears. */}
        <div>
          <p role="alert">{error}</p>
          <p role="status">{announcement}</p>
        </div>
      </div>
    </details>
  )
}
