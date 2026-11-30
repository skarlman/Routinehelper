import { describe, expect, it } from 'vitest'
import type { CatalogStep } from '@/catalog'
import {
  avatarArt,
  celebrationArt,
  restArt,
  stepArt,
  suggestionArt,
  timeUpArt,
  welcomeArt,
} from './art'

/** `has` for a manifest that lists exactly these files. */
const having =
  (...names: string[]) =>
  (name: string) =>
    names.includes(name)
const nothing = having()

/** A catalog entry for the tests: invented, morning, 5 minutes. */
function aCatalogStep(overrides: Partial<CatalogStep> = {}): CatalogStep {
  return {
    id: 'morning-sock',
    emoji: '🧦',
    text: 'Sockor',
    minutes: 5,
    kind: 'morning',
    ...overrides,
  }
}

const minute = (hours: number, minutes: number) => hours * 60 + minutes

describe('avatarArt (115)', () => {
  it('is the avatar picture when the manifest has it', () => {
    expect(avatarArt('fox', having('avatar-fox.webp'))).toBe('avatar-fox.webp')
  })

  it('is null when the picture is not in the manifest', () => {
    expect(avatarArt('fox', having('avatar-bear.webp'))).toBeNull()
  })

  it('is null for an id the app does not know, even if a file of that name were listed', () => {
    expect(avatarArt('fox', nothing)).toBeNull()
  })
})

describe('stepArt (116)', () => {
  const catalog = [aCatalogStep()]
  const file = 'step-morning-sock.webp'

  it('is the picture of the catalog entry when the emoji is unchanged', () => {
    const step = { catalogId: 'morning-sock', emoji: '🧦' }

    expect(stepArt(step, catalog, having(file))).toBe(file)
  })

  it('is null when the emoji was edited', () => {
    const step = { catalogId: 'morning-sock', emoji: '👟' }

    expect(stepArt(step, catalog, having(file))).toBeNull()
  })

  it('is null for a step without a catalogId', () => {
    expect(stepArt({ emoji: '🧦' }, catalog, having(file))).toBeNull()
  })

  it('is null when the catalogId is not in the catalog', () => {
    const step = { catalogId: 'morning-gone', emoji: '🧦' }

    expect(stepArt(step, catalog, having('step-morning-gone.webp'))).toBeNull()
  })

  it('is null when the picture is not in the manifest', () => {
    const step = { catalogId: 'morning-sock', emoji: '🧦' }

    expect(stepArt(step, catalog, nothing)).toBeNull()
  })
})

describe('suggestionArt (116)', () => {
  it('is the picture of the suggestion when the manifest has it', () => {
    expect(suggestionArt(aCatalogStep(), having('step-morning-sock.webp'))).toBe(
      'step-morning-sock.webp',
    )
  })

  it('is null when the picture is not in the manifest', () => {
    expect(suggestionArt(aCatalogStep(), nothing)).toBeNull()
  })
})

describe('celebrationArt (115, 117)', () => {
  it('has the still and the video when both exist', () => {
    const has = having('celebrate-morning.webp', 'celebrate-morning.webm')

    expect(celebrationArt('morning', has)).toEqual({
      still: 'celebrate-morning.webp',
      video: 'celebrate-morning.webm',
    })
  })

  it('has only the still when the video is missing', () => {
    expect(celebrationArt('evening', having('celebrate-evening.webp'))).toEqual({
      still: 'celebrate-evening.webp',
      video: null,
    })
  })

  it('is null when the still is missing, even if the video exists', () => {
    expect(celebrationArt('afternoon', having('celebrate-afternoon.webm'))).toBeNull()
  })

  it('picks the files of the routine it was asked for', () => {
    const has = having('celebrate-morning.webp', 'celebrate-evening.webp')

    expect(celebrationArt('evening', has)?.still).toBe('celebrate-evening.webp')
    expect(celebrationArt('afternoon', has)).toBeNull()
  })
})

describe('restArt (115)', () => {
  const has = having('rest-day.webp', 'rest-night.webp')

  it('is the night picture one minute before 05:00', () => {
    expect(restArt(minute(4, 59), has)).toBe('rest-night.webp')
  })

  it('is the day picture from 05:00', () => {
    expect(restArt(minute(5, 0), has)).toBe('rest-day.webp')
  })

  it('is the day picture at midday', () => {
    expect(restArt(minute(12, 30), has)).toBe('rest-day.webp')
  })

  it('is the day picture at 17:59', () => {
    expect(restArt(minute(17, 59), has)).toBe('rest-day.webp')
  })

  it('is the night picture from 18:00', () => {
    expect(restArt(minute(18, 0), has)).toBe('rest-night.webp')
  })

  it('is the night picture at midnight', () => {
    expect(restArt(0, has)).toBe('rest-night.webp')
  })

  it('is null when the picture for the hour is not in the manifest', () => {
    expect(restArt(minute(12, 0), having('rest-night.webp'))).toBeNull()
    expect(restArt(minute(22, 0), having('rest-day.webp'))).toBeNull()
  })
})

describe('timeUpArt (115)', () => {
  const has = having('timeup-morning.webp', 'timeup-evening.webp', 'timeup-afternoon.webp')

  it('is the morning picture for the morning', () => {
    expect(timeUpArt('morning', has)).toBe('timeup-morning.webp')
  })

  it('is the evening picture for the evening', () => {
    expect(timeUpArt('evening', has)).toBe('timeup-evening.webp')
  })

  it('is never a picture for the afternoon', () => {
    expect(timeUpArt('afternoon', has)).toBeNull()
  })

  it('is null when the picture is not in the manifest', () => {
    expect(timeUpArt('morning', nothing)).toBeNull()
  })
})

describe('welcomeArt (115)', () => {
  it('is the welcome picture when the manifest has it', () => {
    expect(welcomeArt(having('welcome.webp'))).toBe('welcome.webp')
  })

  it('is null when it is not in the manifest', () => {
    expect(welcomeArt(nothing)).toBeNull()
  })
})
