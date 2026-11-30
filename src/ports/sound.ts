import type { Chime } from '@/domain/chimes'

/** The app's two discreet chimes. Never throws. */
export interface SoundPort {
  /** Call on every user gesture: creates the audio context and resumes it until it runs.
   * Browsers keep audio locked until a gesture they accept. Resolves (never rejects) once the
   * attempt is over, whether or not audio now runs. */
  unlock(): Promise<void>
  /** Plays a chime now, or not at all: silent while audio is locked and when Web Audio is
   * missing. Nothing is queued for later. */
  play(chime: Chime): void
}

/** The loudest point of a tone; kept low. */
const PEAK_GAIN = 0.12
/** A soft attack: no click at the start of a tone. */
const ATTACK_S = 0.03
/** Exponential ramps cannot reach zero. */
const SILENCE = 0.0001

interface Tone {
  frequency: number
  /** Seconds after the chime starts. */
  offset: number
  length: number
}

const TONES: Record<Chime, Tone[]> = {
  // "A step should start": one short, high, soft tone.
  step: [{ frequency: 880, offset: 0, length: 0.4 }],
  // "Five minutes left": two lower tones, falling.
  'five-min': [
    { frequency: 523.25, offset: 0, length: 0.35 },
    { frequency: 392, offset: 0.4, length: 0.35 },
  ],
}

function playTone(context: AudioContext, tone: Tone): void {
  const start = context.currentTime + tone.offset
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.type = 'sine'
  oscillator.frequency.value = tone.frequency
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(PEAK_GAIN, start + ATTACK_S)
  gain.gain.exponentialRampToValueAtTime(SILENCE, start + tone.length)
  oscillator.connect(gain)
  gain.connect(context.destination)
  oscillator.start(start)
  oscillator.stop(start + tone.length)
}

/** Chimes generated with Web Audio; no audio files. `createContext` is null when the browser
 * has no Web Audio. */
export function createWebAudioSound(createContext: (() => AudioContext) | null): SoundPort {
  let context: AudioContext | null = null
  return {
    unlock() {
      if (createContext === null) return Promise.resolve()
      try {
        context ??= createContext()
        if (context.state !== 'suspended') return Promise.resolve()
        return context.resume().catch(() => {
          // Still locked: chimes stay silent until a later gesture.
        })
      } catch {
        // Web Audio is unavailable or blocked: chimes stay silent.
        return Promise.resolve()
      }
    },
    play(chime) {
      // A suspended context would keep the tones and play them all on the next tap.
      if (context?.state !== 'running') return
      try {
        for (const tone of TONES[chime]) playTone(context, tone)
      } catch {
        // A chime that cannot be played is skipped.
      }
    },
  }
}

/** The app's sound: Web Audio when the browser has it. */
export function createBrowserSound(): SoundPort {
  const AudioContextClass = typeof AudioContext === 'undefined' ? null : AudioContext
  return createWebAudioSound(AudioContextClass === null ? null : () => new AudioContextClass())
}
