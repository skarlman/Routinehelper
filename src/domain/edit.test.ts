import { describe, expect, it } from 'vitest'
import { aPersonData, aStep, steps, weekday } from '@/test/builders'
import {
  addStep,
  canAddStep,
  removeStep,
  setEndTime,
  stepsOf,
  updateStep,
  validateEmoji,
  validateEndTime,
  validateMinutes,
  validateText,
} from './edit'
import { END_TIME_RANGE, MAX_STEPS, ROUTINE_KINDS, type RoutineKind } from './model'

describe('validateEmoji (criterion 74)', () => {
  it.each([
    ['⭐', '⭐'],
    [' 🪥 ', '🪥'],
    ['👨‍👩‍👧‍👦', '👨‍👩‍👧‍👦'],
    ['🇸🇪', '🇸🇪'],
  ])('accepts %j as %j', (input, value) => {
    expect(validateEmoji(input)).toEqual({ ok: true, value })
  })

  it.each(['', '   ', 'ab', '⭐⭐', 'a', '🪥a', '🪥🪥'])('rejects %j', (input) => {
    expect(validateEmoji(input)).toEqual({ ok: false, message: 'Välj en emoji' })
  })
})

describe('validateText (criterion 74)', () => {
  it('trims the text', () => {
    expect(validateText('  Klä på dig  ')).toEqual({ ok: true, value: 'Klä på dig' })
  })

  it.each(['', '   '])('rejects empty text %j', (input) => {
    expect(validateText(input)).toEqual({ ok: false, message: 'Skriv 1–30 tecken' })
  })

  it('accepts 30 characters', () => {
    expect(validateText('x'.repeat(30))).toEqual({ ok: true, value: 'x'.repeat(30) })
  })

  it('rejects 31 characters', () => {
    expect(validateText('x'.repeat(31))).toEqual({ ok: false, message: 'Skriv 1–30 tecken' })
  })

  it('counts the length after trimming', () => {
    expect(validateText(` ${'x'.repeat(30)} `).ok).toBe(true)
  })
})

describe('validateMinutes (criterion 74)', () => {
  it.each([
    ['1', 1],
    ['5', 5],
    ['60', 60],
  ])('accepts "%s"', (input, value) => {
    expect(validateMinutes(input)).toEqual({ ok: true, value })
  })

  it.each(['0', '61', '2.5', 'abc', '', '-3', '1e1'])('rejects "%s"', (input) => {
    expect(validateMinutes(input)).toEqual({ ok: false, message: '1–60 minuter' })
  })
})

describe('validateEndTime (criteria 74, 87)', () => {
  it.each(ROUTINE_KINDS)('treats an empty %s field as no routine that day', (kind) => {
    expect(validateEndTime(kind, '')).toEqual({ ok: true, value: null })
  })

  it.each(ROUTINE_KINDS)('accepts the first and last allowed %s time', (kind) => {
    const { min, max } = END_TIME_RANGE[kind]
    expect(validateEndTime(kind, min)).toEqual({ ok: true, value: min })
    expect(validateEndTime(kind, max)).toEqual({ ok: true, value: max })
  })

  it('rejects a morning time one minute outside the range with the tab range in the message', () => {
    expect(validateEndTime('morning', '05:00')).toEqual({
      ok: false,
      message: 'Välj en tid mellan 05:01 och 12:59',
    })
    expect(validateEndTime('morning', '13:00').ok).toBe(false)
  })

  it('rejects an afternoon time one minute outside the range with the tab range in the message', () => {
    expect(validateEndTime('afternoon', '13:00')).toEqual({
      ok: false,
      message: 'Välj en tid mellan 13:01 och 19:00',
    })
    expect(validateEndTime('afternoon', '19:01').ok).toBe(false)
  })

  it('rejects an evening time one minute outside the range with the tab range in the message', () => {
    expect(validateEndTime('evening', '19:00')).toEqual({
      ok: false,
      message: 'Välj en tid mellan 19:01 och 23:59',
    })
    expect(validateEndTime('evening', '24:00').ok).toBe(false)
  })

  it.each(['7:30', 'abc', '07:60', '0730'])('rejects the malformed time "%s"', (input) => {
    expect(validateEndTime('morning', input).ok).toBe(false)
  })
})

describe('stepsOf', () => {
  it('returns the steps of the routine in stored order', () => {
    const data = aPersonData().withSteps('afternoon', steps(3)).build()
    expect(stepsOf(data, 'afternoon').map((step) => step.id)).toEqual([
      'steg-1',
      'steg-2',
      'steg-3',
    ])
    expect(stepsOf(data, 'morning').map((step) => step.id)).toEqual(['m1', 'm2'])
  })
})

describe('canAddStep (criterion 80)', () => {
  it('is true below 30 steps', () => {
    const data = aPersonData()
      .withSteps('morning', steps(MAX_STEPS - 1))
      .build()
    expect(canAddStep(data, 'morning')).toBe(true)
  })

  it('is false at 30 steps', () => {
    const data = aPersonData().withSteps('morning', steps(MAX_STEPS)).build()
    expect(canAddStep(data, 'morning')).toBe(false)
  })

  it('looks only at the given routine', () => {
    const data = aPersonData().withSteps('morning', steps(MAX_STEPS)).build()
    expect(canAddStep(data, 'evening')).toBe(true)
  })
})

describe('addStep (criteria 77, 80)', () => {
  it.each<RoutineKind>(['morning', 'afternoon', 'evening'])(
    'appends a default step to the %s routine',
    (kind) => {
      const data = aPersonData().build()
      const before = stepsOf(data, kind).length
      const added = stepsOf(addStep(data, kind, 'new-1'), kind)
      expect(added).toHaveLength(before + 1)
      const last = added[added.length - 1]
      expect(last).toEqual({
        id: 'new-1',
        emoji: '⭐',
        text: 'Nytt steg',
        minutes: 5,
        days: [true, true, true, true, true, true, true],
      })
      expect(last?.catalogId).toBeUndefined()
    },
  )

  it('keeps the existing steps and the other routines', () => {
    const data = aPersonData().build()
    const result = addStep(data, 'morning', 'new-1')
    expect(stepsOf(result, 'morning').slice(0, 2)).toEqual(stepsOf(data, 'morning'))
    expect(result.afternoon).toEqual(data.afternoon)
    expect(result.evening).toEqual(data.evening)
  })

  it('does nothing at 30 steps', () => {
    const data = aPersonData().withSteps('morning', steps(MAX_STEPS)).build()
    expect(addStep(data, 'morning', 'new-1')).toEqual(data)
  })

  it('does not mutate its input', () => {
    const data = aPersonData().build()
    const snapshot = structuredClone(data)
    addStep(data, 'morning', 'new-1')
    expect(data).toEqual(snapshot)
  })
})

describe('updateStep', () => {
  it('patches only the given fields of only that step', () => {
    const data = aPersonData().build()
    const result = updateStep(data, 'morning', 'm1', { text: 'Ta på kläder' })
    const [first, second] = stepsOf(result, 'morning')
    expect(first).toEqual({ ...stepsOf(data, 'morning')[0], text: 'Ta på kläder' })
    expect(second).toEqual(stepsOf(data, 'morning')[1])
  })

  it('can patch emoji, text and minutes together', () => {
    const data = aPersonData().build()
    const result = updateStep(data, 'evening', 'e2', {
      emoji: '🦷',
      text: 'Tandborste',
      minutes: 4,
    })
    expect(stepsOf(result, 'evening')[1]).toMatchObject({
      id: 'e2',
      emoji: '🦷',
      text: 'Tandborste',
      minutes: 4,
    })
  })

  it('leaves the other routines alone', () => {
    const data = aPersonData()
      .withSteps('afternoon', [aStep().withId('m1').build()])
      .build()
    const result = updateStep(data, 'morning', 'm1', { minutes: 9 })
    expect(result.afternoon).toEqual(data.afternoon)
  })

  it('does not mutate its input', () => {
    const data = aPersonData().build()
    const snapshot = structuredClone(data)
    updateStep(data, 'morning', 'm1', { minutes: 9 })
    expect(data).toEqual(snapshot)
  })
})

describe('removeStep', () => {
  it('removes only that step and keeps the order of the rest', () => {
    const data = aPersonData().withSteps('morning', steps(3)).build()
    const result = removeStep(data, 'morning', 'steg-2')
    expect(stepsOf(result, 'morning').map((step) => step.id)).toEqual(['steg-1', 'steg-3'])
  })

  it('leaves the other routines alone', () => {
    const data = aPersonData().build()
    const result = removeStep(data, 'morning', 'm1')
    expect(result.afternoon).toEqual(data.afternoon)
    expect(result.evening).toEqual(data.evening)
  })

  it('does not mutate its input', () => {
    const data = aPersonData().build()
    const snapshot = structuredClone(data)
    removeStep(data, 'morning', 'm1')
    expect(data).toEqual(snapshot)
  })
})

describe('setEndTime (criterion 87)', () => {
  it.each<'afternoon' | 'evening'>(['afternoon', 'evening'])(
    'writes the %s end time of that weekday only',
    (kind) => {
      const data = aPersonData().build()
      const result = setEndTime(data, kind, weekday('wed'), '19:30')
      expect(result[kind].endTimes).toEqual([null, null, '19:30', null, null, null, null])
    },
  )

  it('writes the morning time to walk and leaves drive and defaultTransport alone', () => {
    const data = aPersonData().build()
    const wednesday = data.morning.days[weekday('wed')]
    if (!wednesday) throw new Error('builder must create seven morning days')
    wednesday.drive = '07:45'
    wednesday.defaultTransport = 'drive'
    const result = setEndTime(data, 'morning', weekday('wed'), '07:20')
    expect(result.morning.days[weekday('wed')]).toEqual({
      wake: null,
      walk: '07:20',
      drive: '07:45',
      defaultTransport: 'drive',
    })
    expect(result.morning.days[weekday('tue')]).toEqual(data.morning.days[weekday('tue')])
  })

  it('clears the end time with null', () => {
    const data = aPersonData().withEndTime('evening', 'wed', '20:30').build()
    expect(setEndTime(data, 'evening', weekday('wed'), null).evening.endTimes[2]).toBeNull()
  })

  it('clears the morning walk time with null', () => {
    const data = aPersonData().withEndTime('morning', 'wed', '07:30').build()
    expect(setEndTime(data, 'morning', weekday('wed'), null).morning.days[2]?.walk).toBeNull()
  })

  it('does not mutate its input', () => {
    const data = aPersonData().build()
    const snapshot = structuredClone(data)
    setEndTime(data, 'morning', weekday('wed'), '07:20')
    setEndTime(data, 'evening', weekday('wed'), '20:20')
    expect(data).toEqual(snapshot)
  })
})
