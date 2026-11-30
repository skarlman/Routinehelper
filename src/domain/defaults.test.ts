import { describe, expect, it } from 'vitest'
import { CATALOG } from '@/catalog'
import { defaultPersonData } from './defaults'
import { personDataSchema, type PersonData, type Step } from './model'

function build(): { data: PersonData; issued: string[] } {
  const issued: string[] = []
  const data = defaultPersonData(() => {
    const id = `id-${String(issued.length + 1)}`
    issued.push(id)
    return id
  })
  return { data, issued }
}

const minutesOf = (steps: Step[]) => steps.reduce((sum, step) => sum + step.minutes, 0)
const allSteps = (data: PersonData) => [
  ...data.morning.steps,
  ...data.afternoon.steps,
  ...data.evening.steps,
]

describe('default routines: steps (product spec "Standardrutiner")', () => {
  it('has a morning of 10 steps summing to 41 minutes', () => {
    const { data } = build()
    expect(data.morning.steps).toHaveLength(10)
    expect(minutesOf(data.morning.steps)).toBe(41)
  })

  it('has an afternoon of 5 steps summing to 42 minutes', () => {
    const { data } = build()
    expect(data.afternoon.steps).toHaveLength(5)
    expect(minutesOf(data.afternoon.steps)).toBe(42)
  })

  it('has an evening of 9 steps summing to 51 minutes', () => {
    const { data } = build()
    expect(data.evening.steps).toHaveLength(9)
    expect(minutesOf(data.evening.steps)).toBe(51)
  })

  it('starts the morning with "Upp ur sängen" and ends it with "Skor och jacka på och gå"', () => {
    const { data } = build()
    expect(data.morning.steps[0]).toMatchObject({ emoji: '⏰', text: 'Upp ur sängen', minutes: 2 })
    expect(data.morning.steps[9]?.text).toBe('Skor och jacka på och gå')
  })

  it('has every step active on all seven days', () => {
    const { data } = build()
    for (const step of allSteps(data)) {
      expect(step.days).toEqual([true, true, true, true, true, true, true])
    }
  })
})

describe('default routines: times', () => {
  it('has morning walk 08:00 and drive 08:15 Monday to Friday, nothing at the weekend', () => {
    const { data } = build()
    expect(data.morning.days.map((day) => day.walk)).toEqual([
      '08:00',
      '08:00',
      '08:00',
      '08:00',
      '08:00',
      null,
      null,
    ])
    expect(data.morning.days.map((day) => day.drive)).toEqual([
      '08:15',
      '08:15',
      '08:15',
      '08:15',
      '08:15',
      null,
      null,
    ])
  })

  it('uses walk as the default transport on every morning day', () => {
    const { data } = build()
    expect(data.morning.days).toHaveLength(7)
    expect(data.morning.days.every((day) => day.defaultTransport === 'walk')).toBe(true)
  })

  it('ends the afternoon at 17:00 Monday to Friday, nothing at the weekend', () => {
    const { data } = build()
    expect(data.afternoon.endTimes).toEqual([
      '17:00',
      '17:00',
      '17:00',
      '17:00',
      '17:00',
      null,
      null,
    ])
  })

  it('ends the evening at 20:30 Sunday to Thursday, nothing on Friday and Saturday', () => {
    const { data } = build()
    expect(data.evening.endTimes).toEqual(['20:30', '20:30', '20:30', '20:30', null, null, '20:30'])
  })
})

describe('default routines: ids and catalog link', () => {
  it('gives every step a unique id from the injected newId', () => {
    const { data, issued } = build()
    const ids = allSteps(data).map((step) => step.id)
    expect(new Set(ids).size).toBe(24)
    for (const id of ids) expect(issued).toContain(id)
  })

  it('links every step to an existing catalog entry with the same emoji, text and minutes', () => {
    const { data } = build()
    for (const step of allSteps(data)) {
      const entry = CATALOG.find((candidate) => candidate.id === step.catalogId)
      expect(entry, `catalog entry for "${step.text}"`).toBeDefined()
      expect({ emoji: step.emoji, text: step.text, minutes: step.minutes }).toEqual({
        emoji: entry?.emoji,
        text: entry?.text,
        minutes: entry?.minutes,
      })
    }
  })

  it('parses with personDataSchema', () => {
    const { data } = build()
    expect(personDataSchema.safeParse(data).success).toBe(true)
  })

  it('copies the catalog: changing the result does not change CATALOG', () => {
    const snapshot = structuredClone(CATALOG)
    const { data } = build()
    for (const step of allSteps(data)) {
      step.text = 'changed'
      step.minutes = 1
      step.days[0] = false
    }
    expect(CATALOG).toEqual(snapshot)
  })

  it('returns independent data on every call', () => {
    const first = build().data
    const second = build().data
    const firstStep = first.morning.steps[0]
    if (!firstStep) throw new Error('the morning must have steps')
    firstStep.text = 'changed'
    expect(second.morning.steps[0]?.text).toBe('Upp ur sängen')
  })
})

describe('catalog extras', () => {
  it.each([
    'Gympapåse',
    'Öva instrument',
    'Duscha',
    'Ta med frukt',
    'Biblioteksbok',
    'Vantar och mössa',
    'Nyckel',
    'Mobilen i fickan',
  ])('offers "%s" as an extra step', (text) => {
    expect(CATALOG.some((entry) => entry.text === text)).toBe(true)
  })

  it('has unique catalog ids', () => {
    expect(new Set(CATALOG.map((entry) => entry.id)).size).toBe(CATALOG.length)
    expect(CATALOG.length).toBeGreaterThan(0)
  })
})
