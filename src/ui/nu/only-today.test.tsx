import { screen, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { CATALOG } from '@/catalog'
import {
  ADD_STEP_TITLE,
  ALL_DONE_TEXT,
  EDIT_STEP_TITLE,
  MAX_EXTRA_TEXT,
  ONLY_TODAY_LABEL,
  ONLY_TODAY_TAG,
  OWN_STEP_LABEL,
  removeLabel,
  REMOVED_TEXT,
  UNDO_LABEL,
} from '@/domain/copy'
import { suggestionsFor } from '@/domain/edit'
import type { Session, Step } from '@/domain/model'
import { aPersonData, aSession, aStep, at, sessionKey, steps } from '@/test/builders'
import {
  advance,
  becomeVisibleAt,
  follows,
  nth,
  readPersonData,
  readSession,
  restoreEnvironment,
  startApp,
  statusTexts,
  type StartOptions,
} from '@/test/render-app'

afterEach(restoreEnvironment)

const MINUTE = 60_000
const key = sessionKey('mon', 'morning')

/** Monday morning, end 07:30 every weekday. "Klä på dig" (m1, 5 min), "Ät frukost" (m2, 15 min).
 * Planned starts without temporary steps: m1 07:10, m2 07:15. */
const routines = () => aPersonData().withEndTime('morning', 'all', '07:30')

/** A session of the Monday morning with temporary steps and these check-offs. */
function sessionWith(extraSteps: Step[], checked: string[] = [], chimed: string[] = []): Session {
  return { ...aSession(key, checked), chimed, extraSteps }
}

const rita = () => aStep().withId('rita').withEmoji('🎨').withText('Rita klart').withMinutes(10)

function start(overrides: Partial<StartOptions> = {}) {
  return startApp({ now: at('mon', '07:00'), data: routines().build(), ...overrides })
}

const nuCard = () => screen.getByRole('region', { name: 'Nu' })
const onlyToday = () => screen.getByRole('button', { name: ONLY_TODAY_LABEL })
const addSheet = () => screen.getByRole('dialog', { name: ADD_STEP_TITLE })
const editSheet = () => screen.getByRole('dialog', { name: EDIT_STEP_TITLE })
const listRow = (text: string): HTMLElement => {
  const row = screen.getByRole('checkbox', { name: new RegExp(text) }).closest('li')
  if (row === null) throw new Error(`"${text}" is not in a list item`)
  return row
}
const suggestionButton = (text: string) =>
  nth(within(addSheet()).getAllByRole('button', { name: (name) => name.includes(text) }), 0)
const morningSuggestion = () => nth(suggestionsFor(CATALOG, 'morning'), 0)

async function addSuggestion(user: UserEvent) {
  await user.click(onlyToday())
  await user.click(suggestionButton(morningSuggestion().text))
}

describe('the button "Bara idag" (57)', () => {
  it('is shown below the list while the window is open', () => {
    start()

    expect(follows(screen.getByRole('checkbox', { name: /Ät frukost/ }), onlyToday())).toBe(true)
  })

  it('is shown after the end time has passed, with the calm time-up text', () => {
    start({ now: at('mon', '07:40') })

    expect(onlyToday()).toBeEnabled()
  })

  it('is shown under the celebration', () => {
    start({ session: aSession(key, ['m1', 'm2']) })

    expect(screen.getByRole('heading', { level: 2, name: ALL_DONE_TEXT })).toBeInTheDocument()
    expect(follows(screen.getByRole('checkbox', { name: /Ät frukost/ }), onlyToday())).toBe(true)
  })

  it('is not shown in the rest view', () => {
    start({ now: at('mon', '12:00') })

    expect(screen.queryByRole('button', { name: ONLY_TODAY_LABEL })).not.toBeInTheDocument()
  })

  it('opens the sheet "Lägg till steg" and adds nothing yet', async () => {
    const { user, storage } = start()

    await user.click(onlyToday())

    expect(addSheet()).toHaveAttribute('aria-modal', 'true')
    expect(within(addSheet()).getByRole('button', { name: OWN_STEP_LABEL })).toBeInTheDocument()
    expect(readSession(storage)?.extraSteps ?? []).toEqual([])
  })

  it('returns focus to the button when the sheet is closed with Escape', async () => {
    const { user } = start()
    await user.click(onlyToday())

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(onlyToday()).toHaveFocus()
  })

  it("offers the open routine's own suggestions before the others", async () => {
    const { user } = start({
      now: at('mon', '16:00'),
      data: routines().withEndTime('afternoon', 'all', '17:00').build(),
    })
    await user.click(onlyToday())

    const own = nth(suggestionsFor(CATALOG, 'afternoon'), 0)
    const morning = nth(suggestionsFor(CATALOG, 'morning'), 0)
    expect(follows(suggestionButton(own.text), suggestionButton(morning.text))).toBe(true)
  })
})

describe('adding a temporary step (57)', () => {
  it('adds a chosen suggestion to the stored session and closes the sheet', async () => {
    const { user, storage } = start()
    const suggestion = morningSuggestion()

    await addSuggestion(user)

    const extra = readSession(storage)?.extraSteps ?? []
    expect(extra).toHaveLength(1)
    expect(extra[0]).toMatchObject({
      emoji: suggestion.emoji,
      text: suggestion.text,
      minutes: suggestion.minutes,
    })
    expect(readSession(storage)?.key).toBe(key)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('does not add it to the stored routines', async () => {
    const { user, storage } = start()
    const before = readPersonData(storage)

    await addSuggestion(user)

    expect(readPersonData(storage)).toEqual(before)
  })

  it('keeps the temporary step across a reload within the same occurrence', async () => {
    const { user, reload } = start()
    await addSuggestion(user)

    reload()

    expect(
      screen.getByRole('checkbox', { name: new RegExp(morningSuggestion().text) }),
    ).toBeInTheDocument()
  })

  it('adds "Eget steg" as a temporary "Nytt steg" and opens "Ändra steg" for it', async () => {
    const { user, storage } = start()
    await user.click(onlyToday())

    await user.click(within(addSheet()).getByRole('button', { name: OWN_STEP_LABEL }))

    expect(readSession(storage)?.extraSteps[0]).toMatchObject({
      emoji: '⭐',
      text: 'Nytt steg',
      minutes: 5,
    })
    expect(readPersonData(storage)).toEqual(routines().build())
    expect(editSheet()).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: ADD_STEP_TITLE })).not.toBeInTheDocument()
  })

  it('opens the step sheet of a temporary step without the weekday buttons', async () => {
    const { user } = start()
    await user.click(onlyToday())

    await user.click(within(addSheet()).getByRole('button', { name: OWN_STEP_LABEL }))

    expect(within(editSheet()).queryByRole('group', { name: 'Dagar' })).not.toBeInTheDocument()
    expect(within(editSheet()).getByRole('textbox', { name: 'Text' })).toBeInTheDocument()
  })

  it('focuses the text of the temporary step with all of it selected', async () => {
    const { user } = start()
    await user.click(onlyToday())

    await user.click(within(addSheet()).getByRole('button', { name: OWN_STEP_LABEL }))

    const text = screen.getByRole<HTMLInputElement>('textbox', { name: 'Text' })
    expect(text).toHaveFocus()
    expect(text.selectionStart).toBe(0)
    expect(text.selectionEnd).toBe('Nytt steg'.length)
  })

  it('saves what is typed in that sheet to the temporary step, not to the routines', async () => {
    const { user, storage } = start()
    await user.click(onlyToday())
    await user.click(within(addSheet()).getByRole('button', { name: OWN_STEP_LABEL }))

    await user.keyboard('Rita klart')

    expect(readSession(storage)?.extraSteps[0]?.text).toBe('Rita klart')
    expect(readPersonData(storage)).toEqual(routines().build())
  })
})

describe('a temporary step in the list and on the card (58, 59)', () => {
  it('is listed last', () => {
    start({ session: sessionWith([rita().build()]) })

    const rows = screen.getAllByRole('checkbox').map((box) => box.textContent)
    expect(rows.at(-1)).toContain('Rita klart')
  })

  it('shows the small label "bara idag" in its list row', () => {
    start({ session: sessionWith([rita().build()]) })

    expect(within(listRow('Rita klart')).getByText(ONLY_TODAY_TAG)).toBeInTheDocument()
  })

  it('shows the label on no other row', () => {
    start({ session: sessionWith([rita().build()]) })

    expect(within(listRow('Ät frukost')).queryByText(ONLY_TODAY_TAG)).not.toBeInTheDocument()
  })

  it('shows the label and the text on the Nu card when it is the current step', () => {
    start({ session: sessionWith([rita().build()], ['m1', 'm2']) })

    expect(within(nuCard()).getByText('Rita klart')).toBeInTheDocument()
    expect(within(nuCard()).getByText(ONLY_TODAY_TAG)).toBeInTheDocument()
  })

  it('does not show the label on the Nu card for a step of the routine', () => {
    start({ session: sessionWith([rita().build()]) })

    expect(within(nuCard()).queryByText(ONLY_TODAY_TAG)).not.toBeInTheDocument()
  })

  it('has a remove button "Ta bort <text>" in its row only', () => {
    start({ session: sessionWith([rita().build()]) })

    expect(
      within(listRow('Rita klart')).getByRole('button', { name: removeLabel('Rita klart') }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: removeLabel('Ät frukost') }),
    ).not.toBeInTheDocument()
  })

  it('becomes the Nu card once the routine steps are checked, and "Klart" checks it', async () => {
    const { user, storage } = start({ session: sessionWith([rita().build()], ['m1', 'm2']) })

    await user.click(within(nuCard()).getByRole('button', { name: /Klart/ }))

    expect(readSession(storage)?.checked).toContain('rita')
    expect(screen.getByRole('heading', { level: 2, name: ALL_DONE_TEXT })).toBeInTheDocument()
  })

  it('can be checked and unchecked in the list like any step', async () => {
    const { user, storage } = start({ session: sessionWith([rita().build()]) })

    await user.click(screen.getByRole('checkbox', { name: /Rita klart/ }))
    expect(readSession(storage)?.checked).toEqual(['rita'])

    await user.click(screen.getByRole('checkbox', { name: /Rita klart/ }))
    expect(readSession(storage)?.checked).toEqual([])
  })

  it('keeps the routine steps first when two temporary steps exist', () => {
    const second = aStep().withId('b').withText('Packa gympapåsen').build()
    start({ session: sessionWith([rita().build(), second]) })

    const rows = screen.getAllByRole('checkbox').map((box) => box.textContent)
    expect(rows.at(-2)).toContain('Rita klart')
    expect(rows.at(-1)).toContain('Packa gympapåsen')
  })
})

describe('the celebration and a temporary step (58)', () => {
  it('brings the Nu card back when a step is added after everything was done', async () => {
    const { user } = start({ session: aSession(key, ['m1', 'm2']) })
    expect(screen.queryByRole('region', { name: 'Nu' })).not.toBeInTheDocument()

    await addSuggestion(user)

    expect(nuCard()).toHaveTextContent(morningSuggestion().text)
    expect(screen.queryByRole('heading', { level: 2, name: ALL_DONE_TEXT })).not.toBeInTheDocument()
  })

  it('shows the celebration with confetti again when the temporary step is checked', async () => {
    const { user } = start({ session: aSession(key, ['m1', 'm2']) })
    await addSuggestion(user)

    await user.click(within(nuCard()).getByRole('button', { name: /Klart/ }))

    expect(screen.getByRole('heading', { level: 2, name: ALL_DONE_TEXT })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Konfetti', hidden: true })).toBeInTheDocument()
  })
})

describe('removing a temporary step (59, 79)', () => {
  const removeRita = (user: UserEvent) =>
    user.click(
      within(listRow('Rita klart')).getByRole('button', { name: removeLabel('Rita klart') }),
    )

  it('takes it out of the list and the stored session at once', async () => {
    const { user, storage } = start({ session: sessionWith([rita().build()]) })

    await removeRita(user)

    expect(screen.queryByRole('checkbox', { name: /Rita klart/ })).not.toBeInTheDocument()
    expect(readSession(storage)?.extraSteps).toEqual([])
  })

  it('shows the toast "Borttaget" with "Ångra"', async () => {
    const { user } = start({ session: sessionWith([rita().build()]) })

    await removeRita(user)

    expect(statusTexts().some((text) => text.includes(REMOVED_TEXT))).toBe(true)
    expect(screen.getByRole('button', { name: UNDO_LABEL })).toBeInTheDocument()
  })

  it('asks for no confirmation', async () => {
    const { user } = start({ session: sessionWith([rita().build()]) })

    await removeRita(user)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('puts it back at its place when "Ångra" is pressed', async () => {
    const second = aStep().withId('b').withText('Packa gympapåsen').build()
    const { user, storage } = start({ session: sessionWith([rita().build(), second]) })
    await removeRita(user)

    await user.click(screen.getByRole('button', { name: UNDO_LABEL }))

    expect(readSession(storage)?.extraSteps.map((step) => step.id)).toEqual(['rita', 'b'])
  })

  it('puts it back with its check-off', async () => {
    const { user, storage } = start({ session: sessionWith([rita().build()], ['rita']) })
    await removeRita(user)

    await user.click(screen.getByRole('button', { name: UNDO_LABEL }))

    expect(screen.getByRole('checkbox', { name: /Rita klart/ })).toBeChecked()
    expect(readSession(storage)?.checked).toContain('rita')
  })

  it('keeps the celebration when a temporary step that was checked is removed', async () => {
    const { user } = start({ session: sessionWith([rita().build()], ['m1', 'm2', 'rita']) })
    expect(screen.getByRole('heading', { level: 2, name: ALL_DONE_TEXT })).toBeInTheDocument()

    await removeRita(user)

    expect(screen.getByRole('heading', { level: 2, name: ALL_DONE_TEXT })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: /Rita klart/ })).not.toBeInTheDocument()
  })
})

describe('the limit of temporary steps (61)', () => {
  it('disables the button and says "Max 10 extra steg" at 10 temporary steps', () => {
    start({ session: sessionWith(steps(10, 'extra')) })

    expect(onlyToday()).toBeDisabled()
    expect(screen.getByText(MAX_EXTRA_TEXT)).toBeInTheDocument()
  })

  it('keeps the button enabled and the text away at 9 temporary steps', () => {
    start({ session: sessionWith(steps(9, 'extra')) })

    expect(onlyToday()).toBeEnabled()
    expect(screen.queryByText(MAX_EXTRA_TEXT)).not.toBeInTheDocument()
  })

  it('opens no sheet when the disabled button is pressed', async () => {
    const { user } = start({ session: sessionWith(steps(10, 'extra')) })

    await user.click(onlyToday())

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('enables the button again when one of ten is removed', async () => {
    const { user } = start({ session: sessionWith(steps(10, 'extra')) })

    await user.click(screen.getByRole('button', { name: removeLabel('extra 1') }))

    expect(onlyToday()).toBeEnabled()
    expect(screen.queryByText(MAX_EXTRA_TEXT)).not.toBeInTheDocument()
  })
})

describe('chimes for a temporary step (58, 60)', () => {
  it('chimes earlier for the routine steps, because the temporary step is planned after them', () => {
    // m1 5, m2 15, extra 10 min before 07:30: planned starts 07:00, 07:05, 07:20.
    const { sound } = start({
      now: at('mon', '06:59'),
      session: sessionWith([rita().build()]),
    })
    expect(sound.played).toEqual([])

    advance(MINUTE)

    expect(sound.played).toEqual(['step'])
  })

  it('chimes once for the temporary step when its planned start comes', () => {
    const { sound, storage } = start({
      now: at('mon', '07:19'),
      session: sessionWith([rita().build()], [], ['m1', 'm2']),
    })
    expect(sound.played).toEqual([])

    advance(MINUTE)

    expect(sound.played).toEqual(['step'])
    expect(readSession(storage)?.chimed).toContain('rita')

    advance(MINUTE)
    expect(sound.played).toEqual(['step'])
  })

  it('does not chime when a temporary step is added after its planned start, and records it', async () => {
    const { user, sound, storage } = start({
      now: at('mon', '07:26'),
      session: sessionWith([], [], ['m1', 'm2', 'five-min']),
    })
    await user.click(onlyToday())

    // Its 5 minutes are planned from 07:25: already behind.
    await user.click(within(addSheet()).getByRole('button', { name: OWN_STEP_LABEL }))

    const added = readSession(storage)?.extraSteps[0]
    expect(added).toBeDefined()
    expect(readSession(storage)?.chimed).toContain(added?.id)
    expect(sound.played).toEqual([])

    advance(MINUTE)
    expect(sound.played).toEqual([])
  })
})

describe('when the window closes (61)', () => {
  it('removes the temporary steps with the session', () => {
    const { storage } = start({ session: sessionWith([rita().build()]) })

    // The window closes 60 minutes after the end time, at 08:30.
    advance(91 * MINUTE)

    expect(screen.queryByRole('region', { name: 'Nu' })).not.toBeInTheDocument()
    expect(readSession(storage)).toBeNull()
  })

  it('does not bring them to the next occurrence', () => {
    const { storage } = start({ session: sessionWith([rita().build()]) })
    advance(91 * MINUTE)

    becomeVisibleAt(at('tue', '07:00'))

    expect(screen.queryByText('Rita klart')).not.toBeInTheDocument()
    expect(readSession(storage)?.extraSteps ?? []).toEqual([])
  })
})
