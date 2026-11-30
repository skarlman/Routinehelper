import { describe, expect, it, vi } from 'vitest'
import { createWakeLock } from './wake-lock'

/** Lets the adapter's promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

function fakeApi() {
  const sentinels: { release: ReturnType<typeof vi.fn> }[] = []
  const request = vi.fn(() => {
    const sentinel = { release: vi.fn(() => Promise.resolve()) }
    sentinels.push(sentinel)
    return Promise.resolve(sentinel)
  })
  return { api: { request } as unknown as WakeLock, request, sentinels }
}

describe('screen wake lock (70)', () => {
  it('requests a screen wake lock', async () => {
    const { api, request } = fakeApi()

    createWakeLock(api).request()
    await settle()

    expect(request).toHaveBeenCalledExactlyOnceWith('screen')
  })

  it('releases the lock it holds', async () => {
    const { api, sentinels } = fakeApi()
    const lock = createWakeLock(api)
    lock.request()
    await settle()

    lock.release()
    await settle()

    expect(sentinels[0]?.release).toHaveBeenCalledTimes(1)
  })

  it('does not request again while the lock is held or on its way', async () => {
    const { api, request } = fakeApi()
    const lock = createWakeLock(api)

    lock.request()
    lock.request()
    await settle()
    lock.request()
    await settle()

    expect(request).toHaveBeenCalledTimes(1)
  })

  it('releases a lock that arrives after release was called', async () => {
    const { api, sentinels } = fakeApi()
    const lock = createWakeLock(api)

    lock.request()
    lock.release()
    await settle()

    expect(sentinels[0]?.release).toHaveBeenCalledTimes(1)
  })

  it('requests again after a release', async () => {
    const { api, request } = fakeApi()
    const lock = createWakeLock(api)
    lock.request()
    await settle()
    lock.release()
    await settle()

    lock.request()
    await settle()

    expect(request).toHaveBeenCalledTimes(2)
  })

  it('requests again after the browser dropped the lock by itself', async () => {
    const listeners: (() => void)[] = []
    const request = vi.fn(() =>
      Promise.resolve({
        release: () => Promise.resolve(),
        addEventListener: (type: string, listener: () => void) => {
          if (type === 'release') listeners.push(listener)
        },
      }),
    )
    const lock = createWakeLock({ request } as unknown as WakeLock)
    lock.request()
    await settle()

    // For example when the battery runs low.
    for (const listener of listeners) listener()
    lock.request()
    await settle()

    expect(request).toHaveBeenCalledTimes(2)
  })

  it('does nothing and never throws when the API is missing', () => {
    const lock = createWakeLock(undefined)

    expect(() => {
      lock.request()
      lock.release()
    }).not.toThrow()
  })

  it('swallows a refused request and can try again later', async () => {
    const request = vi
      .fn()
      .mockRejectedValueOnce(new DOMException('refused', 'NotAllowedError'))
      .mockResolvedValue({ release: () => Promise.resolve() })
    const lock = createWakeLock({ request })

    lock.request()
    await settle()
    lock.request()
    await settle()

    expect(request).toHaveBeenCalledTimes(2)
  })
})
