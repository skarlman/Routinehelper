import { screen, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { CATALOG } from '@/catalog'
import {
  ADD_STEP_LABEL,
  ADD_STEP_TITLE,
  DONE_LABEL,
  EDIT_STEP_TITLE,
  EMPTY_ROUTINE_TEXT,
  OWN_STEP_LABEL,
  REMOVE_LABEL,
  WEEKDAY_NAME,
} from '@/domain/copy'
import { suggestionsFor } from '@/domain/edit'
import { MAX_STEPS, type RoutineKind } from '@/domain/model'
import { aPersonData, aStep, at, steps } from '@/test/builders'
import {
  follows,
  nth,
  readPersonData,
  replaceValue,
  restoreEnvironment,
  startApp,
  type StartOptions,
} from '@/test/render-app'

afterEach(restoreEnvironment)

const ALL_ROUTINES = () =>
  aPersonData()
    .withEndTime('morning', 'mon', '07:30')
    .withEndTime('afternoon', 'mon', '17:00')
    .withEndTime('evening', 'mon', '20:30')

/** Opens the editing screen from a rest moment, so the Morgon tab is first. */
async function startEditing(overrides: Partial<StartOptions> = {}) {
  const started = startApp({ now: at('mon', '12:00'), data: ALL_ROUTINES().build(), ...overrides })
  await started.user.click(screen.getByRole('button', { name: 'Inställningar' }))
  return started
}

/** The row button of a step: first in document order, before its move handle. */
const rowButton = (text: string) =>
  nth(screen.getAllByRole('button', { name: new RegExp(`^${text}`) }), 0)
const openStep = (user: UserEvent, text: string) => user.click(rowButton(text))
const editSheet = () => screen.getByRole('dialog', { name: EDIT_STEP_TITLE })
const addSheet = () => screen.getByRole('dialog', { name: ADD_STEP_TITLE })
const inSheet = () => within(editSheet())
const openAddSheet = (user: UserEvent) =>
  user.click(screen.getByRole('button', { name: ADD_STEP_LABEL }))
const field = (role: 'textbox' | 'spinbutton', name: string) => screen.getByRole(role, { name })

/** Names that contain the text of a suggestion, among the buttons of the sheet. */
const suggestionButtons = (text: string) =>
  within(addSheet()).queryAllByRole('button', { name: (name) => name.includes(text) })

describe('the step sheet (73)', () => {
  it('is a modal dialog named "Ändra steg" that opens when a step row is pressed', async () => {
    const { user } = await startEditing()

    await openStep(user, 'Klä på dig')

    expect(editSheet()).toHaveAttribute('aria-modal', 'true')
  })

  it('does not unfold anything in the row any more', async () => {
    const { user } = await startEditing()

    await openStep(user, 'Klä på dig')

    expect(rowButton('Klä på dig')).not.toHaveAttribute('aria-expanded')
    expect(screen.getAllByRole('textbox', { name: 'Text' })).toHaveLength(1)
    expect(editSheet()).toContainElement(field('textbox', 'Text'))
  })

  it('holds the emoji, text and minutes fields with the stored values and the minute steppers', async () => {
    const { user } = await startEditing()

    await openStep(user, 'Ät frukost')

    expect(inSheet().getByRole('textbox', { name: 'Emoji' })).toHaveValue('🥣')
    expect(inSheet().getByRole('textbox', { name: 'Text' })).toHaveValue('Ät frukost')
    expect(inSheet().getByRole('spinbutton', { name: 'Minuter' })).toHaveValue(15)
    expect(inSheet().getByRole('button', { name: 'Minska minuter' })).toBeEnabled()
    expect(inSheet().getByRole('button', { name: 'Öka minuter' })).toBeEnabled()
  })

  it('holds seven weekday buttons in a group "Dagar", pressed for the active days', async () => {
    const step = aStep().withId('g').withText('Gympapåse').onDays('mon', 'wed').build()
    const { user } = await startEditing({
      data: ALL_ROUTINES().withSteps('morning', [step]).build(),
    })

    await openStep(user, 'Gympapåse')

    const days = within(inSheet().getByRole('group', { name: 'Dagar' }))
    expect(days.getAllByRole('button')).toHaveLength(7)
    WEEKDAY_NAME.forEach((name, index) => {
      expect(days.getByRole('button', { name, pressed: index === 0 || index === 2 })).toBeVisible()
    })
  })

  it('holds a group "Snabbval" with the quick choices 2, 5, 10 and 15 minutes', async () => {
    const { user } = await startEditing()

    await openStep(user, 'Klä på dig')

    const quick = within(inSheet().getByRole('group', { name: 'Snabbval' }))
    expect(quick.getAllByRole('button').map((button) => button.textContent)).toEqual(
      expect.arrayContaining(['2 min', '5 min', '10 min', '15 min']),
    )
    expect(quick.getAllByRole('button')).toHaveLength(4)
  })

  it('marks the quick choice that equals the current minutes as pressed', async () => {
    const { user } = await startEditing()

    await openStep(user, 'Klä på dig')

    const quick = within(inSheet().getByRole('group', { name: 'Snabbval' }))
    expect(quick.getByRole('button', { name: '5 min', pressed: true })).toBeVisible()
    expect(quick.getAllByRole('button', { pressed: true })).toHaveLength(1)
  })

  it('marks no quick choice when the minutes match none of them', async () => {
    const step = aStep().withId('s').withText('Sju minuter').withMinutes(7).build()
    const { user } = await startEditing({
      data: ALL_ROUTINES().withSteps('morning', [step]).build(),
    })

    await openStep(user, 'Sju minuter')

    const quick = within(inSheet().getByRole('group', { name: 'Snabbval' }))
    expect(quick.queryAllByRole('button', { pressed: true })).toHaveLength(0)
  })

  it('sets and saves the minutes when a quick choice is pressed', async () => {
    const { user, storage } = await startEditing()
    await openStep(user, 'Klä på dig')

    await user.click(inSheet().getByRole('button', { name: '10 min' }))

    expect(readPersonData(storage).morning.steps[0]?.minutes).toBe(10)
    expect(inSheet().getByRole('spinbutton', { name: 'Minuter' })).toHaveValue(10)
    expect(inSheet().getByRole('button', { name: '10 min', pressed: true })).toBeVisible()
  })

  it('saves a valid text on every input without pressing Klar', async () => {
    const { user, storage } = await startEditing()
    await openStep(user, 'Klä på dig')

    await replaceValue(user, field('textbox', 'Text'), 'Ta på kläder')

    expect(readPersonData(storage).morning.steps[0]?.text).toBe('Ta på kläder')
    expect(editSheet()).toBeInTheDocument()
  })

  it('saves a weekday that is pressed at once', async () => {
    const { user, storage } = await startEditing()
    await openStep(user, 'Klä på dig')

    await user.click(inSheet().getByRole('button', { name: 'Tisdag' }))

    expect(readPersonData(storage).morning.steps[0]?.days[1]).toBe(false)
  })

  it('shows the edited text in the list once the sheet is closed', async () => {
    const { user } = await startEditing()
    await openStep(user, 'Klä på dig')
    await replaceValue(user, field('textbox', 'Text'), 'Ta på kläder')

    await user.click(inSheet().getByRole('button', { name: DONE_LABEL }))

    expect(rowButton('Ta på kläder')).toBeInTheDocument()
  })

  it('closes the sheet when Klar is pressed', async () => {
    const { user } = await startEditing()
    await openStep(user, 'Klä på dig')

    await user.click(inSheet().getByRole('button', { name: DONE_LABEL }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('removes the step and closes the sheet when Ta bort is pressed', async () => {
    const { user, storage } = await startEditing()
    await openStep(user, 'Klä på dig')

    await user.click(inSheet().getByRole('button', { name: REMOVE_LABEL }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(readPersonData(storage).morning.steps.map((step) => step.text)).toEqual(['Ät frukost'])
  })

  it('asks for no confirmation before a step is removed', async () => {
    const { user } = await startEditing()
    await openStep(user, 'Klä på dig')

    await user.click(inSheet().getByRole('button', { name: REMOVE_LABEL }))

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('a sheet is a modal dialog (75)', () => {
  it('moves focus into the sheet when it opens', async () => {
    const { user } = await startEditing()

    await openStep(user, 'Klä på dig')

    expect(editSheet()).toContainElement(document.activeElement as HTMLElement)
  })

  it('keeps focus inside the sheet while Tab is pressed over and over', async () => {
    const { user } = await startEditing()
    await openStep(user, 'Klä på dig')

    for (let press = 0; press < 30; press += 1) {
      await user.tab()
      expect(editSheet()).toContainElement(document.activeElement as HTMLElement)
    }
  })

  it('keeps focus inside the sheet while Shift+Tab is pressed over and over', async () => {
    const { user } = await startEditing()
    await openStep(user, 'Klä på dig')

    for (let press = 0; press < 30; press += 1) {
      await user.tab({ shift: true })
      expect(editSheet()).toContainElement(document.activeElement as HTMLElement)
    }
  })

  it('closes on Escape and returns focus to the row that opened it', async () => {
    const { user } = await startEditing()
    await openStep(user, 'Ät frukost')

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(rowButton('Ät frukost')).toHaveFocus()
  })

  it('closes when the page outside the sheet is pressed', async () => {
    const { user } = await startEditing()
    await openStep(user, 'Klä på dig')

    await user.click(document.body)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('returns focus to the row that opened it when Klar is pressed', async () => {
    const { user } = await startEditing()
    await openStep(user, 'Ät frukost')

    await user.click(inSheet().getByRole('button', { name: DONE_LABEL }))

    expect(rowButton('Ät frukost')).toHaveFocus()
  })

  it('returns focus to "+ Lägg till" when the add sheet is closed with Escape', async () => {
    const { user } = await startEditing()
    await openAddSheet(user)

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: ADD_STEP_LABEL })).toHaveFocus()
  })

  it('keeps focus inside the add sheet while Tab is pressed over and over', async () => {
    const { user } = await startEditing()
    await openAddSheet(user)

    for (let press = 0; press < 60; press += 1) {
      await user.tab()
      expect(addSheet()).toContainElement(document.activeElement as HTMLElement)
    }
  })

  describe('after Ta bort', () => {
    const threeSteps = () => ALL_ROUTINES().withSteps('morning', steps(3)).build()

    it('moves focus to the next row', async () => {
      const { user } = await startEditing({ data: threeSteps() })
      await openStep(user, 'steg 2')

      await user.click(inSheet().getByRole('button', { name: REMOVE_LABEL }))

      expect(rowButton('steg 3')).toHaveFocus()
    })

    it('moves focus to "+ Lägg till" when the last row was removed', async () => {
      const { user } = await startEditing({ data: threeSteps() })
      await openStep(user, 'steg 3')

      await user.click(inSheet().getByRole('button', { name: REMOVE_LABEL }))

      expect(screen.getByRole('button', { name: ADD_STEP_LABEL })).toHaveFocus()
    })
  })
})

describe('the add sheet (76)', () => {
  it('opens a modal dialog named "Lägg till steg" without adding anything yet', async () => {
    const { user, storage } = await startEditing()

    await openAddSheet(user)

    expect(addSheet()).toHaveAttribute('aria-modal', 'true')
    expect(readPersonData(storage).morning.steps).toHaveLength(2)
  })

  it('offers "Eget steg" before every suggestion', async () => {
    const { user } = await startEditing()
    await openAddSheet(user)
    const own = within(addSheet()).getByRole('button', { name: OWN_STEP_LABEL })

    for (const suggestion of suggestionsFor(CATALOG, 'morning')) {
      for (const button of suggestionButtons(suggestion.text)) {
        expect(follows(own, button)).toBe(true)
      }
    }
  })

  const tabs: { kind: RoutineKind; tab: string }[] = [
    { kind: 'morning', tab: 'Morgon' },
    { kind: 'afternoon', tab: 'Eftermiddag' },
    { kind: 'evening', tab: 'Kväll' },
  ]

  it.each(tabs)(
    "lists every suggestion once, the $tab tab's own kind first, then the others",
    async ({ kind, tab }) => {
      const { user } = await startEditing()
      await user.click(screen.getByRole('tab', { name: tab }))
      await openAddSheet(user)

      const expected = suggestionsFor(CATALOG, kind)
      const positions = expected.map((suggestion) => {
        const matches = suggestionButtons(suggestion.text)
        expect(matches, suggestion.text).toHaveLength(1)
        return within(addSheet()).getAllByRole('button').indexOf(nth(matches, 0))
      })
      expect(positions).toEqual([...positions].sort((a, b) => a - b))
      expect(new Set(positions).size).toBe(expected.length)
    },
  )

  it('shows a suggestion that exists in two routines only once', async () => {
    const { user } = await startEditing()
    await openAddSheet(user)

    // "Ta medicin" is in the morning and in the evening catalog with the same emoji.
    expect(suggestionButtons('Ta medicin')).toHaveLength(1)
  })
})

describe('choosing in the add sheet (77)', () => {
  it('appends a copy of the suggestion with a fresh id and closes the sheet', async () => {
    const { user, storage } = await startEditing()
    const suggestion = nth(suggestionsFor(CATALOG, 'morning'), 0)
    await openAddSheet(user)

    await user.click(nth(suggestionButtons(suggestion.text), 0))

    const stored = readPersonData(storage).morning.steps
    expect(stored).toHaveLength(3)
    expect(nth(stored, 2)).toMatchObject({
      emoji: suggestion.emoji,
      text: suggestion.text,
      minutes: suggestion.minutes,
      days: [true, true, true, true, true, true, true],
      catalogId: suggestion.id,
    })
    expect(new Set(stored.map((step) => step.id)).size).toBe(3)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(rowButton(suggestion.text)).toBeInTheDocument()
  })

  it('adds the same suggestion twice as two separate steps', async () => {
    const { user, storage } = await startEditing()
    const suggestion = nth(suggestionsFor(CATALOG, 'morning'), 0)

    await openAddSheet(user)
    await user.click(nth(suggestionButtons(suggestion.text), 0))
    await openAddSheet(user)
    await user.click(nth(suggestionButtons(suggestion.text), 0))

    const stored = readPersonData(storage).morning.steps
    expect(stored.filter((step) => step.catalogId === suggestion.id)).toHaveLength(2)
    expect(new Set(stored.map((step) => step.id)).size).toBe(4)
  })

  it('appends a step to the tab that is open, not to the first tab', async () => {
    const { user, storage } = await startEditing()
    await user.click(screen.getByRole('tab', { name: 'Kväll' }))
    const suggestion = nth(suggestionsFor(CATALOG, 'evening'), 0)

    await openAddSheet(user)
    await user.click(nth(suggestionButtons(suggestion.text), 0))

    expect(readPersonData(storage).evening.steps).toHaveLength(3)
    expect(readPersonData(storage).morning.steps).toHaveLength(2)
  })

  it('appends "Nytt steg" (5 min, all weekdays) when "Eget steg" is pressed', async () => {
    const { user, storage } = await startEditing()
    await openAddSheet(user)

    await user.click(within(addSheet()).getByRole('button', { name: OWN_STEP_LABEL }))

    const added = nth(readPersonData(storage).morning.steps, 2)
    expect(added).toMatchObject({
      emoji: '⭐',
      text: 'Nytt steg',
      minutes: 5,
      days: [true, true, true, true, true, true, true],
    })
    expect(added.catalogId).toBeUndefined()
  })

  it('replaces the add sheet by the step sheet of the new step', async () => {
    const { user } = await startEditing()
    await openAddSheet(user)

    await user.click(within(addSheet()).getByRole('button', { name: OWN_STEP_LABEL }))

    expect(screen.queryByRole('dialog', { name: ADD_STEP_TITLE })).not.toBeInTheDocument()
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(inSheet().getByRole('textbox', { name: 'Text' })).toHaveValue('Nytt steg')
  })

  it('focuses the text of the new step with all of it selected', async () => {
    const { user } = await startEditing()
    await openAddSheet(user)

    await user.click(within(addSheet()).getByRole('button', { name: OWN_STEP_LABEL }))

    const text = screen.getByRole<HTMLInputElement>('textbox', { name: 'Text' })
    expect(text).toHaveFocus()
    expect(text.selectionStart).toBe(0)
    expect(text.selectionEnd).toBe('Nytt steg'.length)
  })

  it('does not offer to add past the most steps a routine holds', async () => {
    await startEditing({ data: ALL_ROUTINES().withSteps('morning', steps(MAX_STEPS)).build() })

    expect(screen.getByRole('button', { name: ADD_STEP_LABEL })).toBeDisabled()
  })
})

describe('a routine without steps (78)', () => {
  it('shows the hint, "+ Lägg till" and "Tider"', async () => {
    await startEditing({ data: ALL_ROUTINES().withSteps('morning', []).build() })

    expect(screen.getByText(EMPTY_ROUTINE_TEXT)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: ADD_STEP_LABEL })).toBeEnabled()
    expect(screen.getByRole('group', { name: 'Tider' })).toBeInTheDocument()
  })

  it('shows no hint on a tab that has steps', async () => {
    await startEditing({ data: ALL_ROUTINES().withSteps('afternoon', []).build() })

    expect(screen.queryByText(EMPTY_ROUTINE_TEXT)).not.toBeInTheDocument()
  })

  it('shows the hint on the tab that is empty only', async () => {
    const { user } = await startEditing({
      data: ALL_ROUTINES().withSteps('evening', []).build(),
    })
    expect(screen.queryByText(EMPTY_ROUTINE_TEXT)).not.toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Kväll' }))

    expect(screen.getByText(EMPTY_ROUTINE_TEXT)).toBeInTheDocument()
  })

  it('drops the hint when the first step is added', async () => {
    const { user } = await startEditing({ data: ALL_ROUTINES().withSteps('morning', []).build() })
    await openAddSheet(user)

    await user.click(nth(suggestionButtons(nth(suggestionsFor(CATALOG, 'morning'), 0).text), 0))

    expect(screen.queryByText(EMPTY_ROUTINE_TEXT)).not.toBeInTheDocument()
  })
})
