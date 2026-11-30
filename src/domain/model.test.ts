import { describe, expect, it } from 'vitest'
import { aPerson, aPersonData, aSession, aStep, sessionKey, steps } from '@/test/builders'
import { defaultPersonData } from './defaults'
import {
  peopleSchema,
  personDataSchema,
  sessionSchema,
  settingsSchema,
  type PersonData,
} from './model'

function valid(): PersonData {
  return aPersonData()
    .withEndTime('morning', 'mon', '07:30')
    .withEndTime('afternoon', 'mon', '17:00')
    .withEndTime('evening', 'mon', '20:30')
    .build()
}

const accepts = (value: unknown) => personDataSchema.safeParse(value).success

/** True only when a valid control value parses and the given value does not, so a schema that
 * rejects everything cannot pass. */
const rejects = (value: unknown) => accepts(valid()) && !accepts(value)

describe('personDataSchema accepts', () => {
  it('a built person with end times in range', () => {
    expect(accepts(valid())).toBe(true)
  })

  it('a person without any end time', () => {
    expect(accepts(aPersonData().build())).toBe(true)
  })

  it('end times at the edges of the ranges', () => {
    const data = aPersonData()
      .withEndTime('morning', 'mon', '05:01')
      .withEndTime('morning', 'tue', '12:59')
      .withEndTime('afternoon', 'mon', '13:01')
      .withEndTime('afternoon', 'tue', '19:00')
      .withEndTime('evening', 'mon', '19:01')
      .withEndTime('evening', 'tue', '23:59')
      .build()
    expect(accepts(data)).toBe(true)
  })

  it('the default routines', () => {
    let counter = 0
    const data = defaultPersonData(() => `id-${String((counter += 1))}`)
    expect(accepts(data)).toBe(true)
  })

  it('a step with a ZWJ emoji, a 30 character text and 60 minutes', () => {
    const step = aStep().withEmoji('👨‍👩‍👧‍👦').withText('x'.repeat(30)).withMinutes(60).build()
    expect(accepts(aPersonData().withSteps('morning', [step]).build())).toBe(true)
  })

  it('a routine with exactly 30 steps', () => {
    expect(accepts(aPersonData().withSteps('evening', steps(30)).build())).toBe(true)
  })

  it('a routine with no steps', () => {
    expect(accepts(aPersonData().withSteps('evening', []).build())).toBe(true)
  })
})

describe('personDataSchema rejects', () => {
  it.each([
    ['a step text of 31 characters', aStep().withText('x'.repeat(31)).build()],
    ['an empty step text', aStep().withText('').build()],
    ['0 minutes', aStep().withMinutes(0).build()],
    ['61 minutes', aStep().withMinutes(61).build()],
    ['2.5 minutes', aStep().withMinutes(2.5).build()],
    ['an emoji longer than 16 UTF-16 units', aStep().withEmoji('x'.repeat(17)).build()],
    ['an empty emoji', aStep().withEmoji('').build()],
    ['days that are not seven long', { ...aStep().build(), days: [true] }],
  ])('%s', (_name, step) => {
    const data = valid()
    data.morning.steps = [step]
    expect(rejects(data)).toBe(true)
  })

  it('31 steps in a routine', () => {
    expect(rejects(aPersonData().withSteps('afternoon', steps(31)).build())).toBe(true)
  })

  it('endTimes that are not seven long', () => {
    const data = valid()
    data.afternoon.endTimes.pop()
    expect(rejects(data)).toBe(true)
  })

  it('morning days that are not seven long', () => {
    const data = valid()
    data.morning.days.pop()
    expect(rejects(data)).toBe(true)
  })

  it('an afternoon end time outside its range', () => {
    expect(rejects(aPersonData().withEndTime('afternoon', 'mon', '19:01').build())).toBe(true)
    expect(rejects(aPersonData().withEndTime('afternoon', 'mon', '13:00').build())).toBe(true)
  })

  it('an evening end time outside its range', () => {
    expect(rejects(aPersonData().withEndTime('evening', 'mon', '18:59').build())).toBe(true)
  })

  it('a morning walk time outside its range', () => {
    expect(rejects(aPersonData().withEndTime('morning', 'mon', '13:00').build())).toBe(true)
    expect(rejects(aPersonData().withEndTime('morning', 'mon', '05:00').build())).toBe(true)
  })

  it('a malformed time such as "7:30"', () => {
    expect(rejects(aPersonData().withEndTime('morning', 'mon', '7:30').build())).toBe(true)
  })

  it('schemaVersion 3', () => {
    expect(rejects({ ...valid(), schemaVersion: 3 })).toBe(true)
  })

  it('values that are not an object', () => {
    expect(rejects(null)).toBe(true)
    expect(rejects('text')).toBe(true)
  })
})

describe('settingsSchema', () => {
  const settings = { schemaVersion: 1, currentPersonId: 'x', soundOn: true }
  const settingsAccepts = (value: unknown) => settingsSchema.safeParse(value).success

  it('accepts the settings of the first start', () => {
    expect(settingsAccepts(settings)).toBe(true)
  })

  it('accepts a null currentPersonId', () => {
    expect(settingsAccepts({ ...settings, currentPersonId: null })).toBe(true)
  })

  it('rejects a currentPersonId that could not be a person id', () => {
    expect(settingsAccepts({ ...settings, currentPersonId: 'a:b' })).toBe(false)
  })

  it('rejects settings with missing fields', () => {
    expect(settingsAccepts(settings)).toBe(true)
    expect(settingsAccepts({ schemaVersion: 1, soundOn: true })).toBe(false)
    expect(settingsAccepts({ schemaVersion: 1, currentPersonId: 'x' })).toBe(false)
  })
})

describe('peopleSchema (criteria 11, 13, 16, 19)', () => {
  const person = aPerson().build()
  const peopleAccepts = (value: unknown) => peopleSchema.safeParse(value).success
  const several = (count: number) =>
    Array.from({ length: count }, (_, index) =>
      aPerson()
        .withId(`p-${String(index)}`)
        .build(),
    )

  it('accepts a valid person', () => {
    expect(peopleAccepts([person])).toBe(true)
  })

  it('accepts a name of 1 and of 20 characters', () => {
    expect(peopleAccepts([{ ...person, name: 'a' }])).toBe(true)
    expect(peopleAccepts([{ ...person, name: 'a'.repeat(20) }])).toBe(true)
  })

  it('rejects an empty name', () => {
    expect(peopleAccepts([person])).toBe(true)
    expect(peopleAccepts([{ ...person, name: '' }])).toBe(false)
  })

  it('rejects a name of 21 characters', () => {
    expect(peopleAccepts([{ ...person, name: 'a'.repeat(20) }])).toBe(true)
    expect(peopleAccepts([{ ...person, name: 'a'.repeat(21) }])).toBe(false)
  })

  it('rejects two people with the same id (they would share stored routines)', () => {
    const twin = aPerson().withName('Sam').build()
    expect(peopleAccepts([person, { ...twin, id: 'other' }])).toBe(true)
    expect(peopleAccepts([person, twin])).toBe(false)
  })

  it('rejects an id with characters outside letters, digits, "-" and "_"', () => {
    expect(peopleAccepts([{ ...person, id: 'a-b_C9' }])).toBe(true)
    expect(peopleAccepts([{ ...person, id: 'a:b' }])).toBe(false)
    expect(peopleAccepts([{ ...person, id: 'a b' }])).toBe(false)
  })

  it('rejects a name with surrounding spaces or only spaces', () => {
    expect(peopleAccepts([{ ...person, name: 'Alex Sam' }])).toBe(true)
    expect(peopleAccepts([{ ...person, name: ' Alex' }])).toBe(false)
    expect(peopleAccepts([{ ...person, name: '   ' }])).toBe(false)
  })

  it('rejects a name with a text-direction control character', () => {
    expect(peopleAccepts([{ ...person, name: 'Al\u202Eex' }])).toBe(false)
    expect(peopleAccepts([{ ...person, name: 'Alex\u200F' }])).toBe(false)
  })

  it('rejects a person without a theme', () => {
    expect(peopleAccepts([person])).toBe(true)
    const withoutTheme = { id: person.id, name: person.name, avatar: person.avatar }
    expect(peopleAccepts([withoutTheme])).toBe(false)
  })

  it('rejects an unknown theme', () => {
    expect(peopleAccepts([person])).toBe(true)
    expect(peopleAccepts([{ ...person, theme: 'neon' }])).toBe(false)
  })

  it.each(['akvarell', 'skog', 'skymning'])('accepts the theme %s', (theme) => {
    expect(peopleAccepts([{ ...person, theme }])).toBe(true)
  })

  it('accepts an avatar id the app does not know (shown as 🙂)', () => {
    expect(peopleAccepts([{ ...person, avatar: 'dragon' }])).toBe(true)
  })

  it('accepts 10 people', () => {
    expect(peopleAccepts(several(10))).toBe(true)
  })

  it('rejects 11 people', () => {
    expect(peopleAccepts(several(10))).toBe(true)
    expect(peopleAccepts(several(11))).toBe(false)
  })
})

describe('sessionSchema', () => {
  const key = sessionKey('mon', 'morning')
  const ids = (count: number) => Array.from({ length: count }, (_, index) => `s-${String(index)}`)
  const sessionAccepts = (value: unknown) => sessionSchema.safeParse(value).success

  it('accepts a session built for an occurrence', () => {
    expect(sessionAccepts(aSession(key, ['m1']))).toBe(true)
  })

  // 30 routine steps plus up to 10 temporary ones (criteria 58, 61).
  it('accepts 40 checked entries', () => {
    expect(sessionAccepts(aSession(key, ids(40)))).toBe(true)
  })

  it('rejects more than 40 checked entries', () => {
    expect(sessionAccepts(aSession(key, ids(40)))).toBe(true)
    expect(sessionAccepts(aSession(key, ids(41)))).toBe(false)
  })

  it('rejects a key that is not a string', () => {
    expect(sessionAccepts(aSession(key))).toBe(true)
    expect(sessionAccepts({ ...aSession(key), key: 5 })).toBe(false)
  })
})
