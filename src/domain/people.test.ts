import { describe, expect, it } from 'vitest'
import { aPerson } from '@/test/builders'
import type { Person } from './model'
import { MAX_PEOPLE } from './model'
import { canAddPerson, createPerson, removePerson, updatePerson, validateName } from './people'

const MESSAGE = 'Skriv 1–20 tecken'

describe('validateName (11, 12)', () => {
  it('accepts a name and returns it', () => {
    expect(validateName('Alex')).toEqual({ ok: true, value: 'Alex' })
  })

  it('trims surrounding spaces', () => {
    expect(validateName('  Alex  ')).toEqual({ ok: true, value: 'Alex' })
  })

  it('accepts exactly 1 character', () => {
    expect(validateName('A')).toEqual({ ok: true, value: 'A' })
  })

  it('accepts exactly 20 characters', () => {
    expect(validateName('a'.repeat(20))).toEqual({ ok: true, value: 'a'.repeat(20) })
  })

  it('rejects an empty name', () => {
    expect(validateName('')).toEqual({ ok: false, message: MESSAGE })
  })

  it('rejects a name of only spaces', () => {
    expect(validateName('    ')).toEqual({ ok: false, message: MESSAGE })
  })

  it('rejects 21 characters', () => {
    expect(validateName('a'.repeat(21))).toEqual({ ok: false, message: MESSAGE })
  })

  it('drops text-direction control characters before trimming and counting', () => {
    expect(validateName('\u202EAlex\u202C ')).toEqual({ ok: true, value: 'Alex' })
    expect(validateName('\u200F\u200E')).toEqual({ ok: false, message: MESSAGE })
  })

  it('counts the length after trimming', () => {
    expect(validateName(` ${'a'.repeat(20)} `)).toEqual({ ok: true, value: 'a'.repeat(20) })
  })
})

describe('createPerson (11)', () => {
  it('makes a person with the id, name and avatar in the akvarell theme', () => {
    expect(createPerson('p-1', 'Alex', 'owl')).toEqual({
      id: 'p-1',
      name: 'Alex',
      avatar: 'owl',
      theme: 'akvarell',
    })
  })
})

describe('canAddPerson (19)', () => {
  const people = (count: number): Person[] =>
    Array.from({ length: count }, (_, index) =>
      aPerson()
        .withId(`p-${String(index)}`)
        .build(),
    )

  it('allows adding with one person', () => {
    expect(canAddPerson(people(1))).toBe(true)
  })

  it('allows adding at 9 people', () => {
    expect(canAddPerson(people(MAX_PEOPLE - 1))).toBe(true)
  })

  it('refuses adding at 10 people', () => {
    expect(MAX_PEOPLE).toBe(10)
    expect(canAddPerson(people(10))).toBe(false)
  })
})

describe('updatePerson (15–17)', () => {
  const alex = aPerson().withId('a').withName('Alex').build()
  const sam = aPerson().withId('s').withName('Sam').withAvatar('bear').build()

  it('changes the name of one person only', () => {
    expect(updatePerson([alex, sam], 's', { name: 'Samira' })).toEqual([
      alex,
      { ...sam, name: 'Samira' },
    ])
  })

  it('changes the avatar and the theme', () => {
    const result = updatePerson([alex], 'a', { avatar: 'owl', theme: 'skog' })
    expect(result).toEqual([{ ...alex, avatar: 'owl', theme: 'skog' }])
  })

  it('does not change the input list', () => {
    const input = [alex]
    updatePerson(input, 'a', { name: 'Alexis' })
    expect(input).toEqual([alex])
  })

  it('leaves the list as it is for an unknown id', () => {
    expect(updatePerson([alex, sam], 'nobody', { name: 'X' })).toEqual([alex, sam])
  })
})

describe('removePerson (20)', () => {
  const alex = aPerson().withId('a').withName('Alex').build()
  const sam = aPerson().withId('s').withName('Sam').build()
  const robin = aPerson().withId('r').withName('Robin').build()

  it('removes a person who is not the current one and keeps the current one', () => {
    expect(removePerson([alex, sam, robin], 'a', 's')).toEqual({
      people: [alex, robin],
      currentId: 'a',
    })
  })

  it('makes the first remaining person current when the current one is removed', () => {
    expect(removePerson([alex, sam, robin], 's', 's')).toEqual({
      people: [alex, robin],
      currentId: 'a',
    })
  })

  it('makes the new first person current when the first and current one is removed', () => {
    expect(removePerson([alex, sam, robin], 'a', 'a')).toEqual({
      people: [sam, robin],
      currentId: 's',
    })
  })

  it('does not remove the last remaining person', () => {
    expect(removePerson([alex], 'a', 'a')).toEqual({ people: [alex], currentId: 'a' })
  })

  it('does not change the input list', () => {
    const input = [alex, sam]
    removePerson(input, 'a', 'a')
    expect(input).toEqual([alex, sam])
  })
})
