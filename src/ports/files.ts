export type ExportOutcome = 'shared' | 'downloaded' | 'cancelled'

/** Moves a person's routines out of and into the app as a file. Never throws or rejects. */
export interface FilePort {
  /** Hands the text to the user as a JSON file: through the share sheet when the browser can
   * share files, otherwise (or when sharing fails) as a download. "cancelled": the user
   * closed the share sheet. */
  exportFile(name: string, text: string): Promise<ExportOutcome>
  /** The file's text, or null when it cannot be read. The caller checks the size first. */
  readText(file: File): Promise<string | null>
}

/** What the port needs from the browser. */
export interface FileEnvironment {
  canShare?: ((data: { files: File[] }) => boolean) | undefined
  share?: ((data: { files: File[] }) => Promise<void>) | undefined
  download: (file: File) => void
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

export function createFilePort(env: FileEnvironment): FilePort {
  function canShare(files: File[]): boolean {
    try {
      return env.share !== undefined && env.canShare?.({ files }) === true
    } catch {
      return false
    }
  }

  return {
    async exportFile(name, text) {
      const file = new File([text], name, { type: 'application/json' })
      if (env.share !== undefined && canShare([file])) {
        try {
          await env.share({ files: [file] })
          return 'shared'
        } catch (error) {
          if (isAbort(error)) return 'cancelled'
        }
      }
      try {
        env.download(file)
      } catch {
        // Nothing more to try; the routines are still in the app.
      }
      return 'downloaded'
    },
    async readText(file) {
      try {
        return await file.text()
      } catch {
        return null
      }
    },
  }
}

/** Saves the file through a temporary blob URL and a link with `download`. No network. */
function downloadInBrowser(file: File): void {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.hidden = true
  document.body.append(link)
  link.click()
  link.remove()
  // Not at once: some browsers start the download from the URL a moment after the click.
  setTimeout(() => {
    URL.revokeObjectURL(url)
  }, 1000)
}

/** The app's file port: the Web Share API when it takes files, else a download. */
export function createBrowserFilePort(): FilePort {
  // Not every browser has the Web Share API, whatever the DOM types say.
  const nav = navigator as Partial<Pick<Navigator, 'canShare' | 'share'>>
  return createFilePort({
    canShare: nav.canShare === undefined ? undefined : (data) => navigator.canShare(data),
    share: nav.share === undefined ? undefined : (data) => navigator.share(data),
    download: downloadInBrowser,
  })
}
