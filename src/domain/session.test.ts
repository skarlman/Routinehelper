import { describe, expect, it } from 'vitest'
import { aPersonData, aSession, at, sessionKey } from '@/test/builders'
import { sessionFor, toggleChecked } from './session'
import { occurrenceOn, type Occurrence } from './windows'

function mondayMorning(): Occurrence {
  const data = aPersonData().withEndTime('morning', 'mon', '07:30').build()
  const occurrence = occurrenceOn(data, 'morning', at('mon', '12:00'))
  if (!occurrence) throw new Error('the Monday morning must occur')
  return occurrence
}

describe('sessionFor (criterion 33)', () => {
  it('returns the stored session when its key matches the occurrence', () => {
    const stored = aSession(sessionKey('mon', 'morning'), ['m1'])
    expect(sessionFor(stored, mondayMorning())).toEqual(stored)
  })

  it('returns a fresh empty session when the stored key belongs to another occurrence', () => {
    const stored = aSession(sessionKey('sun', 'evening'), ['e1'])
    expect(sessionFor(stored, mondayMorning())).toEqual({
      key: sessionKey('mon', 'morning'),
      checked: [],
      chimed: [],
      extraSteps: [],
    })
  })

  it('returns a fresh empty session when nothing is stored', () => {
    expect(sessionFor(null, mondayMorning())).toEqual({
      key: sessionKey('mon', 'morning'),
      checked: [],
      chimed: [],
      extraSteps: [],
    })
  })
})

describe('toggleChecked', () => {
  it('checks a step that is unchecked', () => {
    const session = aSession(sessionKey('mon', 'morning'))
    expect(toggleChecked(session, 'm1').checked).toEqual(['m1'])
  })

  it('unchecks a step that is checked', () => {
    const session = aSession(sessionKey('mon', 'morning'), ['m1', 'm2'])
    expect(toggleChecked(session, 'm1').checked).toEqual(['m2'])
  })

  it('keeps the key and the other fields', () => {
    const session = { ...aSession(sessionKey('mon', 'morning'), ['m1']), chimed: ['m2'] }
    const toggled = toggleChecked(session, 'm2')
    expect(toggled.key).toBe(sessionKey('mon', 'morning'))
    expect(toggled.chimed).toEqual(['m2'])
  })

  it('does not mutate the session it was given', () => {
    const session = aSession(sessionKey('mon', 'morning'), ['m1'])
    toggleChecked(session, 'm2')
    toggleChecked(session, 'm1')
    expect(session.checked).toEqual(['m1'])
  })
})
