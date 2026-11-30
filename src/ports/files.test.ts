import { describe, expect, it, vi } from 'vitest'
import { createFilePort, type FileEnvironment } from './files'

const TEXT = '{"schemaVersion":1}'
const NAME = 'rutiner-2026-11-23.json'

function abortError(): DOMException {
  return new DOMException('The user aborted a request.', 'AbortError')
}

function setup(env: Partial<FileEnvironment> = {}) {
  const download = vi.fn<(file: File) => void>()
  const port = createFilePort({ download, ...env })
  return { port, download }
}

const sharing = (share: FileEnvironment['share']): Partial<FileEnvironment> => ({
  canShare: () => true,
  share,
})

describe('exportFile (105)', () => {
  it('shares a JSON file with the given name when the browser can share files', async () => {
    const share = vi.fn<(data: { files: File[] }) => Promise<void>>(() => Promise.resolve())
    const { port, download } = setup(sharing(share))

    const outcome = await port.exportFile(NAME, TEXT)

    expect(outcome).toBe('shared')
    expect(download).not.toHaveBeenCalled()
    expect(share).toHaveBeenCalledTimes(1)
    const file = share.mock.calls[0]?.[0].files[0]
    expect(file?.name).toBe(NAME)
    expect(file?.type).toBe('application/json')
    expect(await file?.text()).toBe(TEXT)
  })

  it('asks canShare about the file before sharing it', async () => {
    const canShare = vi.fn<(data: { files: File[] }) => boolean>(() => true)
    const { port } = setup({ canShare, share: () => Promise.resolve() })

    await port.exportFile(NAME, TEXT)

    expect(canShare.mock.calls[0]?.[0].files).toHaveLength(1)
  })

  it('reports "cancelled" and downloads nothing when the user closes the share sheet', async () => {
    const { port, download } = setup(sharing(() => Promise.reject(abortError())))

    const outcome = await port.exportFile(NAME, TEXT)

    expect(outcome).toBe('cancelled')
    expect(download).not.toHaveBeenCalled()
  })

  it('downloads the file when sharing fails for another reason', async () => {
    const { port, download } = setup(sharing(() => Promise.reject(new Error('share failed'))))

    const outcome = await port.exportFile(NAME, TEXT)

    expect(outcome).toBe('downloaded')
    expect(download).toHaveBeenCalledTimes(1)
  })

  it('downloads the file when sharing is rejected with a DOMException of another name', async () => {
    const denied = new DOMException('denied', 'NotAllowedError')
    const { port, download } = setup(sharing(() => Promise.reject(denied)))

    expect(await port.exportFile(NAME, TEXT)).toBe('downloaded')
    expect(download).toHaveBeenCalledTimes(1)
  })

  it('downloads the file when the browser cannot share files', async () => {
    const share = vi.fn(() => Promise.resolve())
    const { port, download } = setup({ canShare: () => false, share })

    expect(await port.exportFile(NAME, TEXT)).toBe('downloaded')
    expect(share).not.toHaveBeenCalled()
    expect(download).toHaveBeenCalledTimes(1)
  })

  it('downloads the file when canShare is missing', async () => {
    const { port, download } = setup()

    expect(await port.exportFile(NAME, TEXT)).toBe('downloaded')
    expect(download).toHaveBeenCalledTimes(1)
  })

  it('downloads the file when only canShare exists and share is missing', async () => {
    const { port, download } = setup({ canShare: () => true })

    expect(await port.exportFile(NAME, TEXT)).toBe('downloaded')
    expect(download).toHaveBeenCalledTimes(1)
  })

  it('downloads the file when canShare throws', async () => {
    const { port, download } = setup({
      canShare: () => {
        throw new Error('boom')
      },
      share: () => Promise.resolve(),
    })

    expect(await port.exportFile(NAME, TEXT)).toBe('downloaded')
    expect(download).toHaveBeenCalledTimes(1)
  })

  it('downloads a file with the given name, type and text', async () => {
    const { port, download } = setup()

    await port.exportFile(NAME, TEXT)

    const file = download.mock.calls[0]?.[0]
    expect(file?.name).toBe(NAME)
    expect(file?.type).toBe('application/json')
    expect(await file?.text()).toBe(TEXT)
  })

  it('never rejects, even when the download itself fails', async () => {
    const { port } = setup({
      download: () => {
        throw new Error('no download')
      },
    })

    await expect(port.exportFile(NAME, TEXT)).resolves.toBeDefined()
  })
})

describe('readText (106)', () => {
  it('returns the text of the file', async () => {
    const { port } = setup()

    expect(await port.readText(new File([TEXT], 'in.json', { type: 'application/json' }))).toBe(
      TEXT,
    )
  })

  it('returns null when the file cannot be read, and never rejects', async () => {
    const { port } = setup()
    const unreadable = {} as unknown as File // not something a reader can open

    expect(await port.readText(unreadable)).toBeNull()
  })
})
