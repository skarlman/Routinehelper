import { describe, expect, it } from 'vitest'
import { CATALOG } from '@/catalog'
import { aPersonData, aSession, aStep, at, sessionKey, steps } from '@/test/builders'
import { decideChime, FIVE_MIN_ID } from './chimes'
import {
  ADD_STEP_LABEL,
  ADD_STEP_TITLE,
  COPIED_TEXT,
  COPY_MONDAY_LABEL,
  DONE_LABEL,
  EDIT_STEP_TITLE,
  EMPTY_ROUTINE_TEXT,
  MAX_EXTRA_TEXT,
  moveLabel,
  ONLY_TODAY_LABEL,
  ONLY_TODAY_TAG,
  OWN_STEP_LABEL,
  positionText,
  REMOVE_LABEL,
  removeLabel,
  REMOVED_TEXT,
  UNDO_LABEL,
} from './copy'
import {
  addCatalogStep,
  copyMonday,
  insertStep,
  moveStep,
  removeStep,
  suggestionsFor,
  type Suggestion,
} from './edit'
import { MAX_EXTRA_STEPS, MAX_STEPS, sessionSchema, type Session, type Step } from './model'
import { screenState } from './screen'
import {
  addExtraStep,
  canAddExtraStep,
  pruneSession,
  removeExtraStep,
  restoreExtraStep,
  sessionFor,
  updateExtraStep,
} from './session'
import { occurrenceSteps } from './today'
import { occurrenceOn } from './windows'

const texts = (list: Step[]) => list.map((step) => step.text)
const ids = (list: Step[]) => list.map((step) => step.id)
const ALL_DAYS = [true, true, true, true, true, true, true]

const key = sessionKey('mon', 'morning')
/** A session of the Monday morning that holds these temporary steps. */
function sessionWith(extraSteps: Step[], rest: Partial<Session> = {}): Session {
  return { ...aSession(key), ...rest, extraSteps }
}

function mondayMorning(data = aPersonData().withEndTime('morning', 'mon', '07:30').build()) {
  const occurrence = occurrenceOn(data, 'morning', at('mon', '07:00'))
  if (occurrence === null) throw new Error('the Monday morning must occur')
  return { data, occurrence }
}

/** The text of a suggestion in the catalog's own shape. */
function aSuggestion(overrides: Partial<Suggestion> = {}): Suggestion {
  return {
    id: 'morning-test',
    emoji: '🧦',
    text: 'Strumpor',
    minutes: 4,
    kind: 'morning',
    ...overrides,
  }
}

describe('the copy of editing and temporary steps (57–61, 73–84)', () => {
  const strings: [string, string, string][] = [
    ['EDIT_STEP_TITLE', EDIT_STEP_TITLE, 'Ändra steg'],
    ['ADD_STEP_TITLE', ADD_STEP_TITLE, 'Lägg till steg'],
    ['OWN_STEP_LABEL', OWN_STEP_LABEL, '✏️ Eget steg'],
    ['ADD_STEP_LABEL', ADD_STEP_LABEL, '+ Lägg till'],
    ['DONE_LABEL', DONE_LABEL, 'Klar'],
    ['REMOVE_LABEL', REMOVE_LABEL, 'Ta bort'],
    ['EMPTY_ROUTINE_TEXT', EMPTY_ROUTINE_TEXT, 'Inga steg än. Lägg till ett så visas rutinen 🌱'],
    ['REMOVED_TEXT', REMOVED_TEXT, 'Borttaget'],
    ['COPIED_TEXT', COPIED_TEXT, 'Kopierat'],
    ['UNDO_LABEL', UNDO_LABEL, 'Ångra'],
    ['COPY_MONDAY_LABEL', COPY_MONDAY_LABEL, 'Kopiera måndag till alla vardagar'],
    ['ONLY_TODAY_LABEL', ONLY_TODAY_LABEL, '+ Bara idag'],
    ['ONLY_TODAY_TAG', ONLY_TODAY_TAG, 'bara idag'],
    ['MAX_EXTRA_TEXT', MAX_EXTRA_TEXT, 'Max 10 extra steg'],
  ]

  it.each(strings)('words %s the way the spec says', (_name, actual, expected) => {
    expect(actual).toBe(expected)
  })

  it('names the move handle of a step "Flytta <text>" (83)', () => {
    expect(moveLabel('Klä på dig')).toBe('Flytta Klä på dig')
  })

  it('names the remove button of a temporary step "Ta bort <text>" (59)', () => {
    expect(removeLabel('Rita klart')).toBe('Ta bort Rita klart')
  })

  it('announces a move as "<text>, plats <position> av <total>" (84)', () => {
    expect(positionText('Klä på dig', 3, 10)).toBe('Klä på dig, plats 3 av 10')
  })
})

describe('the session of phase D (58, 61, schema)', () => {
  it('allows at most 10 temporary steps', () => {
    expect(MAX_EXTRA_STEPS).toBe(10)
    expect(sessionSchema.safeParse(sessionWith(steps(10))).success).toBe(true)
    expect(sessionSchema.safeParse(sessionWith(steps(11))).success).toBe(false)
  })

  it('reads a stored session without temporary steps as one with none', () => {
    const stored = { key, checked: ['m1'], chimed: ['m1'] }

    const parsed = sessionSchema.safeParse(stored)

    expect(parsed.success).toBe(true)
    expect(parsed.data?.extraSteps).toEqual([])
  })

  it('rejects a temporary step that is not a valid step', () => {
    const broken = { ...aStep().build(), minutes: 0 }

    expect(sessionSchema.safeParse(sessionWith([broken])).success).toBe(false)
  })

  it('allows 40 check-offs and 41 chime entries, and no more', () => {
    const entries = (count: number) =>
      Array.from({ length: count }, (_, index) => `s-${String(index)}`)

    expect(sessionSchema.safeParse(aSession(key, entries(40))).success).toBe(true)
    expect(sessionSchema.safeParse(aSession(key, entries(41))).success).toBe(false)
    expect(sessionSchema.safeParse({ ...aSession(key), chimed: entries(41) }).success).toBe(true)
    expect(sessionSchema.safeParse({ ...aSession(key), chimed: entries(42) }).success).toBe(false)
  })

  it('starts a fresh session without temporary steps', () => {
    const { occurrence } = mondayMorning()

    expect(sessionFor(null, occurrence).extraSteps).toEqual([])
  })
})

describe("today's steps with temporary steps (58)", () => {
  const data = aPersonData()
    .withEndTime('morning', 'all', '07:30')
    .withSteps('morning', [
      aStep().withId('tue-only').withText('Bara tisdag').onDays('tue').build(),
      aStep().withId('a').withText('Varje dag').build(),
    ])
    .build()
  const extra = aStep().withId('x').withText('Rita klart').onDays('tue').build()

  it("follows the routine's steps with the session's temporary steps, last", () => {
    const { occurrence } = mondayMorning(data)

    const listed = occurrenceSteps(data, occurrence, sessionWith([extra]))

    expect(texts(listed)).toEqual(['Varje dag', 'Rita klart'])
  })

  it('ignores the weekdays of a temporary step', () => {
    const { occurrence } = mondayMorning(data)

    expect(ids(occurrenceSteps(data, occurrence, sessionWith([extra])))).toContain('x')
  })

  it('leaves out the temporary steps of a session that belongs to another occurrence', () => {
    const { occurrence } = mondayMorning(data)
    const other = { ...sessionWith([extra]), key: sessionKey('sun', 'evening') }

    expect(texts(occurrenceSteps(data, occurrence, other))).toEqual(['Varje dag'])
  })

  it('has only the routine steps when there is no session', () => {
    const { occurrence } = mondayMorning(data)

    expect(texts(occurrenceSteps(data, occurrence, null))).toEqual(['Varje dag'])
  })
})

describe('adding a temporary step (57, 60)', () => {
  const end = at('mon', '07:30')
  const extra = () => aStep().withId('x').withText('Rita klart').withMinutes(5).build()

  it('appends the step with every weekday on', () => {
    const partial = aStep().withId('x').onDays('tue').build()

    const added = addExtraStep(sessionWith([]), partial, end, at('mon', '07:00'))

    expect(added.extraSteps).toHaveLength(1)
    expect(added.extraSteps[0]?.days).toEqual(ALL_DAYS)
  })

  it('appends after the temporary steps that are already there', () => {
    const first = aStep().withId('first').build()

    const added = addExtraStep(sessionWith([first]), extra(), end, at('mon', '07:00'))

    expect(ids(added.extraSteps)).toEqual(['first', 'x'])
  })

  it('does not touch the session it was given', () => {
    const session = sessionWith([])

    addExtraStep(session, extra(), end, at('mon', '07:26'))

    expect(session.extraSteps).toEqual([])
    expect(session.chimed).toEqual([])
  })

  it('records the step as chimed when its planned start has passed (60)', () => {
    // 5 minutes before 07:30: the planned start is 07:25.
    const added = addExtraStep(sessionWith([]), extra(), end, at('mon', '07:26'))

    expect(added.chimed).toContain('x')
  })

  it('records the step as chimed when its planned start is this very minute (60)', () => {
    const added = addExtraStep(sessionWith([]), extra(), end, at('mon', '07:25'))

    expect(added.chimed).toContain('x')
  })

  it('does not record the step while its planned start is still ahead', () => {
    const added = addExtraStep(sessionWith([]), extra(), end, at('mon', '07:24'))

    expect(added.chimed).not.toContain('x')
  })

  it('leaves the other chime entries alone', () => {
    const session = sessionWith([], { chimed: ['m1', FIVE_MIN_ID] })

    const added = addExtraStep(session, extra(), end, at('mon', '07:26'))

    expect(added.chimed).toEqual(['m1', FIVE_MIN_ID, 'x'])
  })

  it('allows 9 temporary steps to become 10, and then no more (61)', () => {
    expect(canAddExtraStep(sessionWith(steps(9)))).toBe(true)
    expect(canAddExtraStep(sessionWith(steps(10)))).toBe(false)
  })

  it('does not add an eleventh temporary step', () => {
    const full = sessionWith(steps(10))

    const added = addExtraStep(full, extra(), end, at('mon', '07:00'))

    expect(added).toEqual(full)
  })
})

describe('changing, removing and restoring a temporary step (59, 79)', () => {
  const first = aStep().withId('x1').withText('Ett').build()
  const second = aStep().withId('x2').withText('Två').build()
  const third = aStep().withId('x3').withText('Tre').build()
  const session = () =>
    sessionWith([first, second, third], {
      checked: ['m1', 'x2'],
      chimed: ['x2', 'x3', FIVE_MIN_ID],
    })

  it('updates the emoji, text and minutes of one temporary step', () => {
    const updated = updateExtraStep(session(), 'x2', { text: 'Två!', minutes: 9, emoji: '🎨' })

    expect(updated.extraSteps[1]).toMatchObject({ id: 'x2', text: 'Två!', minutes: 9, emoji: '🎨' })
    expect(updated.extraSteps[0]).toEqual(first)
  })

  it('removes the step with its check-off and chime entry', () => {
    const removed = removeExtraStep(session(), 'x2')

    expect(ids(removed.extraSteps)).toEqual(['x1', 'x3'])
    expect(removed.checked).toEqual(['m1'])
    expect(removed.chimed).toEqual(['x3', FIVE_MIN_ID])
  })

  it('puts a removed step back at its position', () => {
    const removed = removeExtraStep(session(), 'x2')

    const restored = restoreExtraStep(removed, second, 1, false)

    expect(ids(restored.extraSteps)).toEqual(['x1', 'x2', 'x3'])
    expect(restored.checked).toEqual(['m1'])
  })

  it('puts a removed step back with its check-off', () => {
    const removed = removeExtraStep(session(), 'x2')

    const restored = restoreExtraStep(removed, second, 1, true)

    expect(restored.checked).toContain('x2')
  })

  it('keeps the temporary steps when check-offs are pruned to the existing steps', () => {
    const pruned = pruneSession(session(), ['m1', 'm2', 'x1', 'x2', 'x3'])

    expect(ids(pruned.extraSteps)).toEqual(['x1', 'x2', 'x3'])
    expect(pruned.checked).toEqual(['m1', 'x2'])
  })
})

describe('the Nu view with temporary steps (58)', () => {
  // Routine: "Klä på dig" m1 5 min, "Ät frukost" m2 15 min. End 07:30.
  const data = aPersonData().withEndTime('morning', 'all', '07:30').build()
  const extra = aStep().withId('x').withText('Rita klart').withMinutes(10).build()

  it('lists a temporary step last and marks it as temporary', () => {
    const view = screenState(data, sessionWith([extra]), at('mon', '07:00'), 'Alex')

    if (view.view === 'rest') throw new Error('the morning is open')
    expect(view.steps.map((entry) => entry.step.id)).toEqual(['m1', 'm2', 'x'])
    expect(view.steps.map((entry) => entry.temporary)).toEqual([false, false, true])
  })

  it('makes a temporary step the current one when it is the first unchecked', () => {
    const session = sessionWith([extra], { checked: ['m1', 'm2'] })

    const view = screenState(data, session, at('mon', '07:00'), 'Alex')

    expect(view.view).toBe('active')
    expect(view.view === 'active' && view.current.id).toBe('x')
  })

  it('does not show the celebration while a temporary step is unchecked', () => {
    const session = sessionWith([extra], { checked: ['m1', 'm2'] })

    expect(screenState(data, session, at('mon', '07:00'), 'Alex').view).not.toBe('allDone')
  })

  it('shows the celebration when the temporary step is checked as well', () => {
    const session = sessionWith([extra], { checked: ['m1', 'm2', 'x'] })

    expect(screenState(data, session, at('mon', '07:00'), 'Alex').view).toBe('allDone')
  })

  it('shows the Nu card again when a temporary step is added after everything was done', () => {
    const done = sessionWith([], { checked: ['m1', 'm2'] })
    expect(screenState(data, done, at('mon', '07:00'), 'Alex').view).toBe('allDone')

    const added = sessionWith([extra], { checked: ['m1', 'm2'] })

    expect(screenState(data, added, at('mon', '07:00'), 'Alex').view).toBe('active')
  })

  it('gives a temporary step that is the last one left until the end time', () => {
    const session = sessionWith([extra], { checked: ['m1', 'm2'] })

    const view = screenState(data, session, at('mon', '07:00'), 'Alex')

    expect(view.view === 'active' && view.nuTime).toBe('10 min · klar senast 07:30')
  })

  it('makes room for a temporary step in the finish time of the steps before it', () => {
    const without = screenState(data, sessionWith([]), at('mon', '06:30'), 'Alex')
    const withExtra = screenState(data, sessionWith([extra]), at('mon', '06:30'), 'Alex')

    expect(without.view === 'active' && without.nuTime).toBe('5 min · klar senast 07:15')
    expect(withExtra.view === 'active' && withExtra.nuTime).toBe('5 min · klar senast 07:05')
  })

  it('shows no temporary steps from a session of another occurrence', () => {
    const other = { ...sessionWith([extra]), key: sessionKey('sun', 'evening') }

    const view = screenState(data, other, at('mon', '07:00'), 'Alex')

    if (view.view === 'rest') throw new Error('the morning is open')
    expect(view.steps.map((entry) => entry.step.id)).toEqual(['m1', 'm2'])
  })
})

describe('chimes with temporary steps (58)', () => {
  // m1 5 min, m2 15 min, x 10 min, end 07:30: planned starts 07:00, 07:05 and 07:20.
  const data = aPersonData().withEndTime('morning', 'all', '07:30').build()
  const extra = aStep().withId('x').withText('Rita klart').withMinutes(10).build()
  const end = at('mon', '07:30')

  function decide(time: string, session: Session) {
    const { occurrence } = mondayMorning(data)
    return decideChime({
      steps: occurrenceSteps(data, occurrence, session),
      checked: session.checked,
      chimed: session.chimed,
      end,
      now: at('mon', time),
    })
  }

  it('moves the planned starts of the routine steps earlier by the temporary step', () => {
    expect(decide('07:05', sessionWith([extra]))).toEqual({ play: 'step', chimed: ['m1', 'm2'] })
    expect(decide('07:05', sessionWith([]))).toEqual({ play: null, chimed: [] })
  })

  it('chimes for the temporary step when its planned start comes, once', () => {
    const session = sessionWith([extra], { chimed: ['m1', 'm2'] })

    expect(decide('07:19', session).play).toBeNull()
    expect(decide('07:20', session)).toEqual({ play: 'step', chimed: ['m1', 'm2', 'x'] })
  })

  it('does not chime for a temporary step that is recorded as chimed', () => {
    const session = sessionWith([extra], { chimed: ['m1', 'm2', 'x'] })

    expect(decide('07:21', session)).toEqual({ play: null, chimed: ['m1', 'm2', 'x'] })
  })
})

describe('suggestionsFor (76)', () => {
  const catalog: Suggestion[] = [
    aSuggestion({ id: 'm-1', text: 'Morgon ett', emoji: '🌅', kind: 'morning' }),
    aSuggestion({ id: 'e-1', text: 'Kväll ett', emoji: '🌙', kind: 'evening' }),
    aSuggestion({ id: 'a-1', text: 'Eftermiddag ett', emoji: '🌤️', kind: 'afternoon' }),
    aSuggestion({ id: 'm-2', text: 'Morgon två', emoji: '☕', kind: 'morning' }),
    aSuggestion({ id: 'e-2', text: 'Kväll två', emoji: '📖', kind: 'evening' }),
  ]

  it("puts the tab's own suggestions first, in catalog order, and the others after", () => {
    expect(suggestionsFor(catalog, 'morning').map((entry) => entry.id)).toEqual([
      'm-1',
      'm-2',
      'e-1',
      'a-1',
      'e-2',
    ])
    expect(suggestionsFor(catalog, 'evening').map((entry) => entry.id)).toEqual([
      'e-1',
      'e-2',
      'm-1',
      'a-1',
      'm-2',
    ])
  })

  it('lists every suggestion once when the emoji and text differ', () => {
    expect(suggestionsFor(catalog, 'afternoon')).toHaveLength(catalog.length)
  })

  it('shows suggestions with the same emoji and text once, the first in the order winning', () => {
    const twins: Suggestion[] = [
      aSuggestion({ id: 'e-med', text: 'Ta medicin', emoji: '💊', kind: 'evening' }),
      aSuggestion({ id: 'm-med', text: 'Ta medicin', emoji: '💊', kind: 'morning' }),
      aSuggestion({ id: 'm-other', text: 'Annat', emoji: '🔑', kind: 'morning' }),
    ]

    expect(suggestionsFor(twins, 'morning').map((entry) => entry.id)).toEqual(['m-med', 'm-other'])
    expect(suggestionsFor(twins, 'evening').map((entry) => entry.id)).toEqual(['e-med', 'm-other'])
  })

  it('keeps suggestions that share only the text or only the emoji', () => {
    const near: Suggestion[] = [
      aSuggestion({ id: 'one', text: 'Samma', emoji: '🔑' }),
      aSuggestion({ id: 'two', text: 'Samma', emoji: '🎒' }),
      aSuggestion({ id: 'three', text: 'Annan', emoji: '🔑' }),
    ]

    expect(suggestionsFor(near, 'morning')).toHaveLength(3)
  })

  it('shows each emoji and text pair of the real catalog once', () => {
    const pairs = suggestionsFor(CATALOG, 'morning').map((entry) => `${entry.emoji} ${entry.text}`)

    expect(new Set(pairs).size).toBe(pairs.length)
    expect(pairs.length).toBeLessThan(CATALOG.length)
  })

  it('does not change the catalog it was given', () => {
    const before = structuredClone(catalog)

    suggestionsFor(catalog, 'evening')

    expect(catalog).toEqual(before)
  })
})

describe('addCatalogStep (77)', () => {
  const data = aPersonData().build()

  it("appends a copy of the suggestion with the given id, all weekdays on and the suggestion's catalogId", () => {
    const suggestion = aSuggestion({ id: 'morning-key', emoji: '🔑', text: 'Nyckel', minutes: 1 })

    const added = addCatalogStep(data, 'morning', 'new-id', suggestion)

    expect(added.morning.steps).toHaveLength(3)
    expect(added.morning.steps[2]).toEqual({
      id: 'new-id',
      emoji: '🔑',
      text: 'Nyckel',
      minutes: 1,
      days: ALL_DAYS,
      catalogId: 'morning-key',
    })
  })

  it('leaves the other routines and the existing steps alone', () => {
    const added = addCatalogStep(data, 'evening', 'new-id', aSuggestion())

    expect(added.morning).toEqual(data.morning)
    expect(added.evening.steps.slice(0, 2)).toEqual(data.evening.steps)
  })

  it('does not mutate its input', () => {
    const before = structuredClone(data)

    addCatalogStep(data, 'morning', 'new-id', aSuggestion())

    expect(data).toEqual(before)
  })

  it('returns the data unchanged when the routine holds the most steps allowed', () => {
    const full = aPersonData().withSteps('morning', steps(MAX_STEPS)).build()

    expect(addCatalogStep(full, 'morning', 'new-id', aSuggestion())).toEqual(full)
  })
})

describe('moveStep (83, 84)', () => {
  const data = aPersonData().withSteps('morning', steps(4)).build()
  const order = (result: ReturnType<typeof moveStep>) => texts(result.morning.steps)

  it('moves a step down the list', () => {
    expect(order(moveStep(data, 'morning', 0, 2))).toEqual(['steg 2', 'steg 3', 'steg 1', 'steg 4'])
  })

  it('moves a step up the list', () => {
    expect(order(moveStep(data, 'morning', 3, 1))).toEqual(['steg 1', 'steg 4', 'steg 2', 'steg 3'])
  })

  it('moves a step to the very end and to the very start', () => {
    expect(order(moveStep(data, 'morning', 0, 3))).toEqual(['steg 2', 'steg 3', 'steg 4', 'steg 1'])
    expect(order(moveStep(data, 'morning', 3, 0))).toEqual(['steg 4', 'steg 1', 'steg 2', 'steg 3'])
  })

  it('keeps every step intact and leaves the other routines alone', () => {
    const moved = moveStep(data, 'morning', 1, 3)

    expect([...moved.morning.steps].sort((a, b) => a.id.localeCompare(b.id))).toEqual(
      [...data.morning.steps].sort((a, b) => a.id.localeCompare(b.id)),
    )
    expect(moved.afternoon).toBe(data.afternoon)
    expect(moved.evening).toBe(data.evening)
  })

  it('returns the same data when the step does not move', () => {
    expect(moveStep(data, 'morning', 2, 2)).toBe(data)
  })

  it.each([
    { label: 'a negative from', from: -1, to: 1 },
    { label: 'a from past the end', from: 4, to: 1 },
    { label: 'a negative to', from: 1, to: -1 },
    { label: 'a to past the end', from: 1, to: 4 },
  ])('returns the same data for $label', ({ from, to }) => {
    expect(moveStep(data, 'morning', from, to)).toBe(data)
  })

  it('does not mutate its input', () => {
    const before = structuredClone(data)

    moveStep(data, 'morning', 0, 3)

    expect(data).toEqual(before)
  })
})

describe('insertStep and the undo of a removal (79)', () => {
  const data = aPersonData().withSteps('morning', steps(3)).build()
  const second = aStep().withId('steg-2').withText('steg 2').build()

  it('puts a step at an index', () => {
    const inserted = insertStep(data, 'morning', aStep().withText('Ny').build(), 1)

    expect(texts(inserted.morning.steps)).toEqual(['steg 1', 'Ny', 'steg 2', 'steg 3'])
  })

  it('puts a step first when the index is 0', () => {
    expect(texts(insertStep(data, 'morning', second, 0).morning.steps)[0]).toBe('steg 2')
  })

  it('puts a step last when the index is past the end', () => {
    const inserted = insertStep(data, 'morning', aStep().withText('Sist').build(), 99)

    expect(texts(inserted.morning.steps).at(-1)).toBe('Sist')
    expect(inserted.morning.steps).toHaveLength(4)
  })

  it('restores the data a removal started from', () => {
    const removed = removeStep(data, 'morning', 'steg-2')

    expect(insertStep(removed, 'morning', second, 1)).toEqual(data)
  })

  it('does not mutate its input', () => {
    const before = structuredClone(data)

    insertStep(data, 'morning', second, 0)

    expect(data).toEqual(before)
  })
})

describe('copyMonday (89)', () => {
  function morningWeek() {
    const data = aPersonData().withEndTime('morning', 'all', '07:00').build()
    data.morning.days[0] = { wake: null, walk: '07:30', drive: '07:45', defaultTransport: 'drive' }
    return data
  }

  it('copies the morning walk time, ride time and default to Tuesday to Friday', () => {
    const copied = copyMonday(morningWeek(), 'morning')

    for (const index of [1, 2, 3, 4]) {
      expect(copied.morning.days[index]).toEqual({
        wake: null,
        walk: '07:30',
        drive: '07:45',
        defaultTransport: 'drive',
      })
    }
  })

  it('leaves Monday, Saturday and Sunday of the morning untouched', () => {
    const data = morningWeek()
    const copied = copyMonday(data, 'morning')

    expect(copied.morning.days[0]).toEqual(data.morning.days[0])
    expect(copied.morning.days[5]).toEqual(data.morning.days[5])
    expect(copied.morning.days[6]).toEqual(data.morning.days[6])
  })

  it('copies an empty Monday time over the other weekdays as well', () => {
    const data = morningWeek()
    data.morning.days[0] = { wake: null, walk: null, drive: null, defaultTransport: 'walk' }

    const copied = copyMonday(data, 'morning')

    expect(copied.morning.days[2]).toEqual({
      wake: null,
      walk: null,
      drive: null,
      defaultTransport: 'walk',
    })
  })

  it.each(['afternoon', 'evening'] as const)(
    'copies the %s end time of Monday to Tuesday to Friday only',
    (kind) => {
      const data = aPersonData().withEndTime(kind, 'mon', kind === 'evening' ? '20:30' : '17:00')
      data.withEndTime(kind, ['tue', 'sat', 'sun'], kind === 'evening' ? '21:00' : '16:00')
      const before = data.build()

      const copied = copyMonday(before, kind)

      const monday = kind === 'evening' ? '20:30' : '17:00'
      expect(copied[kind].endTimes).toEqual([
        monday,
        monday,
        monday,
        monday,
        monday,
        before[kind].endTimes[5],
        before[kind].endTimes[6],
      ])
    },
  )

  it('leaves the steps and the other routines alone', () => {
    const data = morningWeek()

    const copied = copyMonday(data, 'morning')

    expect(copied.morning.steps).toEqual(data.morning.steps)
    expect(copied.afternoon).toEqual(data.afternoon)
    expect(copied.evening).toEqual(data.evening)
  })

  it('does not mutate its input', () => {
    const data = morningWeek()
    const before = structuredClone(data)

    copyMonday(data, 'morning')
    copyMonday(data, 'afternoon')

    expect(data).toEqual(before)
  })
})
