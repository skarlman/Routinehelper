import { act, screen, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import {
  ADD_STEP_LABEL,
  ADD_STEP_TITLE,
  DONE_LABEL,
  EDIT_STEP_TITLE,
  ONLY_TODAY_LABEL,
  OWN_STEP_LABEL,
  REMOVE_LABEL,
} from '@/domain/copy'
import { CATALOG } from '@/catalog'
import { suggestionsFor } from '@/domain/edit'
import { aPersonData, at, steps } from '@/test/builders'
import { nth, restoreEnvironment, startApp, type Started } from '@/test/render-app'

afterEach(restoreEnvironment)

const data = () =>
  aPersonData().withEndTime('morning', 'mon', '07:30').withSteps('morning', steps(3)).build()

/** Monday 07:07: the morning is open, so the Nu view is the layer below everything. */
function start(now = at('mon', '07:07')) {
  return startApp({ now, data: data() })
}

const back = (started: Started) => {
  act(() => {
    started.history.back()
  })
}

const openEditing = (user: UserEvent) =>
  user.click(screen.getByRole('button', { name: 'Inställningar' }))
const openStepSheet = (user: UserEvent) =>
  user.click(nth(screen.getAllByRole('button', { name: /^steg 1/ }), 0))
const openAddSheet = (user: UserEvent) =>
  user.click(screen.getByRole('button', { name: ADD_STEP_LABEL }))
const openNewPerson = (user: UserEvent) =>
  user.click(screen.getByRole('button', { name: '+ Ny person' }))

const tablist = () => screen.queryByRole('tablist', { hidden: true })
const editSheet = () => screen.queryByRole('dialog', { name: EDIT_STEP_TITLE })
const addSheet = () => screen.queryByRole('dialog', { name: ADD_STEP_TITLE })
const nuHeading = () => screen.queryByRole('heading', { level: 1, name: /Morgon/ })
const nameField = () => screen.queryByRole('textbox', { name: 'Vad heter du?' })

describe('opening a layer adds one history entry (111)', () => {
  it('starts with no entry', () => {
    const { history } = start()

    expect(history.entries).toEqual([])
  })

  it('adds one entry when the editing screen is opened', async () => {
    const { user, history } = start()

    await openEditing(user)

    expect(history.entries).toEqual(['edit'])
  })

  it('adds one more when a step sheet is opened', async () => {
    const { user, history } = start()
    await openEditing(user)

    await openStepSheet(user)

    expect(history.entries).toEqual(['edit', 'sheet'])
  })

  it('adds one when the add sheet is opened', async () => {
    const { user, history } = start()
    await openEditing(user)

    await openAddSheet(user)

    expect(history.entries).toEqual(['edit', 'sheet'])
  })

  it('adds one when the "Bara idag" sheet is opened over the Nu view', async () => {
    const { user, history } = start()

    await user.click(screen.getByRole('button', { name: ONLY_TODAY_LABEL }))

    expect(history.entries).toEqual(['sheet'])
  })

  it('adds "newPerson" on top of the editing screen when a new person is started', async () => {
    const { user, history } = start()
    await openEditing(user)

    await openNewPerson(user)

    expect(history.entries).toEqual(['edit', 'newPerson'])
    expect(nameField()).toBeInTheDocument()
  })
})

describe('the system back button closes the top layer only (111)', () => {
  it('closes the step sheet and leaves the editing screen', async () => {
    const started = start()
    await openEditing(started.user)
    await openStepSheet(started.user)

    back(started)

    expect(editSheet()).not.toBeInTheDocument()
    expect(tablist()).toBeInTheDocument()
    expect(started.history.entries).toEqual(['edit'])
  })

  it('closes the add sheet and leaves the editing screen', async () => {
    const started = start()
    await openEditing(started.user)
    await openAddSheet(started.user)

    back(started)

    expect(addSheet()).not.toBeInTheDocument()
    expect(tablist()).toBeInTheDocument()
  })

  it('closes the editing screen and shows the Nu view', async () => {
    const started = start()
    await openEditing(started.user)

    back(started)

    expect(tablist()).not.toBeInTheDocument()
    expect(nuHeading()).toBeInTheDocument()
    expect(started.history.entries).toEqual([])
  })

  it('takes the sheet, then the editing screen, with two presses', async () => {
    const started = start()
    await openEditing(started.user)
    await openStepSheet(started.user)

    back(started)
    back(started)

    expect(editSheet()).not.toBeInTheDocument()
    expect(tablist()).not.toBeInTheDocument()
    expect(nuHeading()).toBeInTheDocument()
  })

  it('closes the "Bara idag" sheet and stays in the Nu view', async () => {
    const started = start()
    await started.user.click(screen.getByRole('button', { name: ONLY_TODAY_LABEL }))

    back(started)

    expect(addSheet()).not.toBeInTheDocument()
    expect(nuHeading()).toBeInTheDocument()
    expect(started.history.exits).toBe(0)
  })

  it('closes the new-person screen and returns to the editing screen', async () => {
    const started = start()
    await openEditing(started.user)
    await openNewPerson(started.user)

    back(started)

    expect(nameField()).not.toBeInTheDocument()
    expect(tablist()).toBeInTheDocument()
    expect(started.history.entries).toEqual(['edit'])
  })

  it('keeps what was typed into a step when the sheet is closed with back', async () => {
    const started = start()
    await openEditing(started.user)
    await openStepSheet(started.user)
    await started.user.type(screen.getByRole('textbox', { name: 'Text' }), '!')

    back(started)

    expect(screen.getAllByRole('button', { name: /^steg 1!/ }).length).toBeGreaterThan(0)
  })
})

describe('leaving the app (111)', () => {
  it('counts as leaving the app when back is pressed with no layer open, and the Nu view stays', () => {
    const started = start()

    back(started)

    expect(started.history.exits).toBe(1)
    expect(nuHeading()).toBeInTheDocument()
  })

  it('does the same from the rest view', () => {
    const started = start(at('mon', '12:00'))

    back(started)

    expect(started.history.exits).toBe(1)
    expect(screen.getByRole('main')).toBeInTheDocument()
  })

  it('leaves the app only after the layers are closed', async () => {
    const started = start()
    await openEditing(started.user)

    back(started)
    expect(started.history.exits).toBe(0)
    back(started)

    expect(started.history.exits).toBe(1)
  })
})

describe('closing a layer in the UI removes its entry (111)', () => {
  it('removes the entry of the editing screen when "Tillbaka" is pressed', async () => {
    const { user, history } = start()
    await openEditing(user)

    await user.click(screen.getByRole('button', { name: 'Tillbaka' }))

    expect(history.entries).toEqual([])
  })

  it('removes the entry of a sheet when "Klar" is pressed', async () => {
    const { user, history } = start()
    await openEditing(user)
    await openStepSheet(user)

    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: DONE_LABEL }))

    expect(history.entries).toEqual(['edit'])
  })

  it('removes the entry of a sheet when Escape is pressed', async () => {
    const { user, history } = start()
    await openEditing(user)
    await openStepSheet(user)

    await user.keyboard('{Escape}')

    expect(history.entries).toEqual(['edit'])
  })

  it('removes the entry of a sheet when the page outside it is pressed', async () => {
    const { user, history } = start()
    await openEditing(user)
    await openStepSheet(user)

    await user.click(document.body)

    expect(history.entries).toEqual(['edit'])
  })

  it('removes the entry of the add sheet when a suggestion is chosen', async () => {
    const { user, history } = start()
    await openEditing(user)
    await openAddSheet(user)
    const suggestion = nth(suggestionsFor(CATALOG, 'morning'), 0)

    await user.click(
      nth(
        within(screen.getByRole('dialog')).getAllByRole('button', {
          name: (name) => name.includes(suggestion.text),
        }),
        0,
      ),
    )

    expect(history.entries).toEqual(['edit'])
  })

  it('keeps one sheet entry when "Eget steg" replaces the add sheet by the step sheet', async () => {
    const { user, history } = start()
    await openEditing(user)
    await openAddSheet(user)

    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: OWN_STEP_LABEL }),
    )

    expect(editSheet()).toBeInTheDocument()
    expect(history.entries).toEqual(['edit', 'sheet'])
  })

  it('removes the entry of a sheet when its step is removed', async () => {
    const { user, history } = start()
    await openEditing(user)
    await openStepSheet(user)

    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: REMOVE_LABEL }))

    expect(history.entries).toEqual(['edit'])
  })

  it('removes the entry of the new-person screen when "Avbryt" is pressed', async () => {
    const { user, history } = start()
    await openEditing(user)
    await openNewPerson(user)

    await user.click(screen.getByRole('button', { name: 'Avbryt' }))

    expect(history.entries).toEqual(['edit'])
    expect(tablist()).toBeInTheDocument()
  })

  it('removes both entries when a new person is completed and the Nu view shows', async () => {
    const { user, history } = start()
    await openEditing(user)
    await openNewPerson(user)

    await user.type(screen.getByRole('textbox', { name: 'Vad heter du?' }), 'Sam')
    await user.click(screen.getByRole('button', { name: 'Börja' }))

    expect(history.entries).toEqual([])
  })

  it('does not reopen a closed sheet on the next back: it closes the editing screen', async () => {
    const started = start()
    await openEditing(started.user)
    await openStepSheet(started.user)
    await started.user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: DONE_LABEL }),
    )

    back(started)

    expect(editSheet()).not.toBeInTheDocument()
    expect(tablist()).not.toBeInTheDocument()
    expect(nuHeading()).toBeInTheDocument()
  })

  it('does not reopen the editing screen on the next back after "Tillbaka"', async () => {
    const started = start()
    await openEditing(started.user)
    await started.user.click(screen.getByRole('button', { name: 'Tillbaka' }))

    back(started)

    expect(tablist()).not.toBeInTheDocument()
    expect(nuHeading()).toBeInTheDocument()
    expect(started.history.exits).toBe(1)
  })
})

describe('a reload (111)', () => {
  it('starts in the Nu view, whatever layers were open', async () => {
    const started = start()
    await openEditing(started.user)
    await openStepSheet(started.user)

    started.reload()

    expect(tablist()).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(nuHeading()).toBeInTheDocument()
  })
})
