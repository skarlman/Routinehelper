import { describe, expect, it, vi } from 'vitest'
import { createWebAudioSound } from './sound'

/** A recording stand-in for the parts of Web Audio the adapter may use. */
function fakeContext(startTime = 10) {
  interface Tone {
    type: string
    frequency: number
    start: number
    stop: number
    /** Every gain value that was scheduled, with its time. */
    gain: { value: number; time: number }[]
  }
  const tones: Tone[] = []
  const context = {
    currentTime: startTime,
    state: 'suspended',
    destination: {},
    resume: vi.fn(() => {
      context.state = 'running'
      return Promise.resolve()
    }),
    createGain() {
      const points: { value: number; time: number }[] = []
      const record = (value: number, time: number) => {
        points.push({ value, time })
      }
      return {
        points,
        gain: {
          value: 1,
          setValueAtTime: record,
          linearRampToValueAtTime: record,
          exponentialRampToValueAtTime: record,
          setTargetAtTime: record,
        },
        connect: (target: unknown) => target,
      }
    },
    createOscillator() {
      const tone: Tone = { type: 'sine', frequency: 440, start: -1, stop: -1, gain: [] }
      tones.push(tone)
      const frequency = {
        get value() {
          return tone.frequency
        },
        set value(value: number) {
          tone.frequency = value
        },
        setValueAtTime(value: number) {
          tone.frequency = value
        },
      }
      return {
        get type() {
          return tone.type
        },
        set type(value: string) {
          tone.type = value
        },
        frequency,
        connect(target: { points?: { value: number; time: number }[] }) {
          if (target.points) tone.gain = target.points
          return target
        },
        start(time = context.currentTime) {
          tone.start = time
        },
        stop(time = context.currentTime) {
          tone.stop = time
        },
      }
    },
  }
  return { context, tones }
}

function unlocked() {
  const fake = fakeContext()
  const create = vi.fn(() => fake.context as unknown as AudioContext)
  const sound = createWebAudioSound(create)
  void sound.unlock()
  return { ...fake, sound, create }
}

const peak = (points: { value: number; time: number }[]) =>
  points.reduce((highest, point) => (point.value > highest.value ? point : highest), {
    value: 0,
    time: 0,
  })

describe('Web Audio sound (67, 68)', () => {
  it('creates no audio context and plays nothing before the first unlock', () => {
    const fake = fakeContext()
    const create = vi.fn(() => fake.context as unknown as AudioContext)
    const sound = createWebAudioSound(create)

    sound.play('step')

    expect(create).not.toHaveBeenCalled()
    expect(fake.tones).toEqual([])
  })

  it('creates and resumes the audio context on unlock, once', () => {
    const { sound, create, context } = unlocked()

    void sound.unlock()

    expect(create).toHaveBeenCalledTimes(1)
    expect(context.resume).toHaveBeenCalled()
  })

  it('plays the step chime as one soft sine tone around 880 Hz for about 0.4 s', () => {
    const { sound, tones, context } = unlocked()

    sound.play('step')

    expect(tones).toHaveLength(1)
    const [tone] = tones
    expect(tone?.type).toBe('sine')
    expect(tone?.frequency).toBeGreaterThan(800)
    expect(tone?.frequency).toBeLessThan(960)
    expect(tone?.start).toBeGreaterThanOrEqual(context.currentTime)
    const length = (tone?.stop ?? 0) - (tone?.start ?? 0)
    expect(length).toBeGreaterThanOrEqual(0.3)
    expect(length).toBeLessThanOrEqual(0.5)
  })

  it('keeps the peak gain at or below 0.15 with an attack of at least 20 ms', () => {
    const { sound, tones } = unlocked()

    sound.play('step')

    const [tone] = tones
    const top = peak(tone?.gain ?? [])
    expect(top.value).toBeGreaterThan(0)
    expect(top.value).toBeLessThanOrEqual(0.15)
    expect(top.time - (tone?.start ?? 0)).toBeGreaterThanOrEqual(0.02)
  })

  it('lets the tone decay to almost nothing before it stops', () => {
    const { sound, tones } = unlocked()

    sound.play('step')

    const [tone] = tones
    const last = tone?.gain.at(-1)
    expect(last?.value).toBeLessThan(0.01)
  })

  it('plays the five-minute chime as two lower tones, around 523 Hz and then 392 Hz', () => {
    const { sound, tones } = unlocked()

    sound.play('five-min')

    expect(tones).toHaveLength(2)
    const [first, second] = tones
    expect(first?.frequency).toBeGreaterThan(500)
    expect(first?.frequency).toBeLessThan(550)
    expect(second?.frequency).toBeGreaterThan(370)
    expect(second?.frequency).toBeLessThan(415)
    expect(second?.start).toBeGreaterThan(first?.start ?? 0)
    for (const tone of tones) {
      const length = tone.stop - tone.start
      expect(length).toBeGreaterThanOrEqual(0.25)
      expect(length).toBeLessThanOrEqual(0.45)
      expect(peak(tone.gain).value).toBeLessThanOrEqual(0.15)
    }
  })

  it('tries to resume again on a later unlock when the first resume was refused', () => {
    const fake = fakeContext()
    fake.context.resume
      .mockImplementationOnce(() => Promise.reject(new Error('no user activation')))
      .mockImplementation(() => {
        fake.context.state = 'running'
        return Promise.resolve()
      })
    const sound = createWebAudioSound(() => fake.context as unknown as AudioContext)

    void sound.unlock()
    void sound.unlock()

    expect(fake.context.resume).toHaveBeenCalledTimes(2)
  })

  it('plays nothing while the context is not running, so a later tap sets off no old chime', () => {
    const fake = fakeContext()
    let resolveResume: () => void = () => undefined
    fake.context.resume.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveResume = () => {
            fake.context.state = 'running'
            resolve()
          }
        }),
    )
    const sound = createWebAudioSound(() => fake.context as unknown as AudioContext)
    void sound.unlock()

    sound.play('step')
    sound.play('five-min')
    resolveResume()

    expect(fake.tones).toEqual([])
  })

  it('resolves unlock once the context runs, so a chime right after it is heard', async () => {
    const fake = fakeContext()
    const sound = createWebAudioSound(() => fake.context as unknown as AudioContext)

    await sound.unlock()
    sound.play('step')

    expect(fake.tones).toHaveLength(1)
  })

  it('resolves unlock without throwing when Web Audio is missing or refused', async () => {
    const refusing = fakeContext()
    refusing.context.resume.mockImplementation(() => Promise.reject(new Error('blocked')))

    await expect(createWebAudioSound(null).unlock()).resolves.toBeUndefined()
    await expect(
      createWebAudioSound(() => refusing.context as unknown as AudioContext).unlock(),
    ).resolves.toBeUndefined()
  })

  it('does not resume a context that is already running', () => {
    const { sound, context } = unlocked()
    const calls = context.resume.mock.calls.length

    void sound.unlock()

    expect(context.resume).toHaveBeenCalledTimes(calls)
  })

  it('is a silent no-op that never throws when Web Audio is missing', () => {
    const sound = createWebAudioSound(null)

    expect(() => {
      void sound.unlock()
      sound.play('step')
      sound.play('five-min')
    }).not.toThrow()
  })

  it('never throws when the audio context cannot be created or used', () => {
    const failing = createWebAudioSound(() => {
      throw new Error('not allowed')
    })
    const broken = createWebAudioSound(
      () =>
        ({
          state: 'suspended',
          resume: () => Promise.reject(new Error('blocked')),
          createOscillator: () => {
            throw new Error('broken')
          },
        }) as unknown as AudioContext,
    )

    expect(() => {
      void failing.unlock()
      failing.play('step')
      void broken.unlock()
      broken.play('step')
    }).not.toThrow()
  })
})
