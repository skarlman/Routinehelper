import { describe, expect, it } from 'vitest'
import { AVATARS } from '@/domain/avatars'
import { CATALOG } from '@/catalog'
import { ART } from './art-manifest'

/** The real files of public/art/, by name. Only the keys are used: nothing is loaded. */
const onDisk = Object.keys(import.meta.glob('/public/art/*')).map((path) => path.split('/').at(-1))

// The size limit (2 MB) needs the file system: e2e/art-manifest.spec.ts.

describe('the art manifest (114)', () => {
  it('lists a file that exists for every name', () => {
    expect(ART.filter((name) => !onDisk.includes(name))).toEqual([])
  })

  it('lists every file in public/art', () => {
    expect(onDisk.filter((name) => name !== undefined && !ART.includes(name))).toEqual([])
  })

  it('lists no name twice', () => {
    expect(new Set(ART).size).toBe(ART.length)
  })

  it('is sorted and holds bare file names without a directory', () => {
    expect(ART).toEqual([...ART].sort())
    expect(ART.filter((name) => name.includes('/'))).toEqual([])
  })
})

describe('the set of art (113)', () => {
  it('has a picture for every avatar', () => {
    const missing = AVATARS.map((avatar) => `avatar-${avatar.id}.webp`).filter(
      (name) => !ART.includes(name),
    )

    expect(missing).toEqual([])
  })

  it('has a picture for every catalog step', () => {
    const missing = CATALOG.map((step) => `step-${step.id}.webp`).filter(
      (name) => !ART.includes(name),
    )

    expect(missing).toEqual([])
  })

  it('has a still and a video for every routine', () => {
    const missing = (['morning', 'afternoon', 'evening'] as const)
      .flatMap((kind) => [`celebrate-${kind}.webp`, `celebrate-${kind}.webm`])
      .filter((name) => !ART.includes(name))

    expect(missing).toEqual([])
  })

  it('has the welcome, rest and time-up pictures', () => {
    const missing = [
      'welcome.webp',
      'rest-day.webp',
      'rest-night.webp',
      'timeup-morning.webp',
      'timeup-evening.webp',
    ].filter((name) => !ART.includes(name))

    expect(missing).toEqual([])
  })
})
