import { act, screen, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import {
  COPIED_TEXT,
  COPY_MONDAY_LABEL,
  DONE_LABEL,
  moveLabel,
  REMOVE_LABEL,
  REMOVED_TEXT,
  UNDO_LABEL,
} from '@/domain/copy'
import type { PersonData } from '@/domain/model'
import { aPersonData, aSession, at, sessionKey, steps } from '@/test/builders'
import {
  advance,
  follows,
  nth,
  readPersonData,
  readSession,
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

async function startEditing(overrides: Partial<StartOptions> = {}) {
  const started = startApp({ now: at('mon', '12:00'), data: ALL_ROUTINES().build(), ...overrides })
  await started.user.click(screen.getByRole('button', { name: 'Inställningar' }))
  return started
}

const rowButton = (text: string) =>
  nth(screen.getAllByRole('button', { name: new RegExp(`^${text}`) }), 0)

async function removeInSheet(user: UserEvent, text: string) {
  await user.click(rowButton(text))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: REMOVE_LABEL }))
}

/** The toast: the live region that holds an undo button. Null when none is shown. */
function toast(): HTMLElement | null {
  return (
    screen
      .queryAllByRole('status')
      .find((region) => within(region).queryByRole('button', { name: UNDO_LABEL }) !== null) ?? null
  )
}
const undoButton = () => screen.getByRole('button', { name: UNDO_LABEL })
const stored = (data: PersonData) => data.morning.steps.map((step) => step.text)

describe('the move handle (83)', () => {
  it('gives every step row a second button named "Flytta <text>"', async () => {
    await startEditing()

    expect(screen.getByRole('button', { name: moveLabel('Klä på dig') })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: moveLabel('Ät frukost') })).toBeInTheDocument()
  })

  it('keeps the handle outside the row button, so pressing the row still opens the sheet', async () => {
    const { user } = await startEditing()
    const handle = screen.getByRole('button', { name: moveLabel('Klä på dig') })

    expect(rowButton('Klä på dig')).not.toContainElement(handle)
    expect(rowButton('Klä på dig')).not.toBe(handle)
    await user.click(rowButton('Klä på dig'))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('keeps the handle in the same list item as its row, after the row button', async () => {
    await startEditing()
    const handle = screen.getByRole('button', { name: moveLabel('Ät frukost') })

    const item = handle.closest('li')
    expect(item).not.toBeNull()
    expect(item).toContainElement(rowButton('Ät frukost'))
    expect(follows(rowButton('Ät frukost'), handle)).toBe(true)
  })

  it('names the handle after the edited text', async () => {
    const { user } = await startEditing()
    await user.click(rowButton('Klä på dig'))
    await user.clear(screen.getByRole('textbox', { name: 'Text' }))
    await user.paste('Ta på kläder')
    await user.click(screen.getByRole('button', { name: DONE_LABEL }))

    expect(screen.getByRole('button', { name: moveLabel('Ta på kläder') })).toBeInTheDocument()
  })
})

describe('the toast after a removal (79)', () => {
  const threeSteps = () => ALL_ROUTINES().withSteps('morning', steps(3)).build()

  it('shows "Borttaget" with an "Ångra" button as a polite status', async () => {
    const { user } = await startEditing({ data: threeSteps() })

    await removeInSheet(user, 'steg 2')

    const shown = toast()
    expect(shown).not.toBeNull()
    expect(shown).toHaveTextContent(REMOVED_TEXT)
    expect(shown?.getAttribute('aria-live') ?? 'polite').toBe('polite')
  })

  it('shows no toast before anything was removed', async () => {
    await startEditing({ data: threeSteps() })

    expect(toast()).toBeNull()
  })

  it('stays for 5 seconds and then goes away', async () => {
    const { user } = await startEditing({ data: threeSteps() })
    await removeInSheet(user, 'steg 2')

    advance(4_900)
    expect(toast()).not.toBeNull()

    advance(200)
    expect(toast()).toBeNull()
  })

  it('stays while focus is inside it, however long', async () => {
    const { user } = await startEditing({ data: threeSteps() })
    await removeInSheet(user, 'steg 2')

    act(() => {
      undoButton().focus()
    })
    advance(30_000)

    expect(toast()).not.toBeNull()
  })

  it('goes away when focus leaves it after the 5 seconds have passed', async () => {
    const { user } = await startEditing({ data: threeSteps() })
    await removeInSheet(user, 'steg 2')
    act(() => {
      undoButton().focus()
    })
    advance(30_000)

    act(() => {
      undoButton().blur()
    })
    advance(100)

    expect(toast()).toBeNull()
  })

  it('stays when focus leaves it before the 5 seconds have passed, until they have', async () => {
    const { user } = await startEditing({ data: threeSteps() })
    await removeInSheet(user, 'steg 2')
    act(() => {
      undoButton().focus()
    })
    advance(1_000)

    act(() => {
      undoButton().blur()
    })
    expect(toast()).not.toBeNull()

    advance(4_500)
    expect(toast()).toBeNull()
  })

  it('puts the step back at its position when "Ångra" is pressed, and drops the toast', async () => {
    const { user, storage } = await startEditing({ data: threeSteps() })
    const before = readPersonData(storage)
    await removeInSheet(user, 'steg 2')
    expect(stored(readPersonData(storage))).toEqual(['steg 1', 'steg 3'])

    await user.click(undoButton())

    expect(readPersonData(storage)).toEqual(before)
    expect(rowButton('steg 2')).toBeInTheDocument()
    expect(toast()).toBeNull()
  })

  it('puts the first and the last step back where they were', async () => {
    const { user, storage } = await startEditing({ data: threeSteps() })

    await removeInSheet(user, 'steg 1')
    await user.click(undoButton())
    expect(stored(readPersonData(storage))).toEqual(['steg 1', 'steg 2', 'steg 3'])

    await removeInSheet(user, 'steg 3')
    await user.click(undoButton())
    expect(stored(readPersonData(storage))).toEqual(['steg 1', 'steg 2', 'steg 3'])
  })

  it('replaces the toast by a new one, so that only the latest removal can be undone', async () => {
    const { user, storage } = await startEditing({ data: threeSteps() })
    await removeInSheet(user, 'steg 1')
    await removeInSheet(user, 'steg 3')

    expect(screen.getAllByRole('button', { name: UNDO_LABEL })).toHaveLength(1)
    await user.click(undoButton())

    expect(stored(readPersonData(storage))).toEqual(['steg 2', 'steg 3'])
  })

  it('gives a new toast its own 5 seconds', async () => {
    const { user } = await startEditing({ data: threeSteps() })
    await removeInSheet(user, 'steg 1')
    advance(4_000)
    await removeInSheet(user, 'steg 2')

    advance(4_000)

    expect(toast()).not.toBeNull()
  })

  it('brings back the check-off of a step that was checked when it was removed', async () => {
    const session = aSession(sessionKey('mon', 'morning'), ['m1'])
    const { user, storage } = await startEditing({
      now: at('mon', '07:07'),
      data: ALL_ROUTINES().build(),
      session,
    })
    await removeInSheet(user, 'Klä på dig')

    await user.click(undoButton())
    await user.click(screen.getByRole('button', { name: 'Tillbaka' }))

    expect(screen.getByRole('checkbox', { name: /Klä på dig/ })).toBeChecked()
    expect(readSession(storage)?.checked).toContain('m1')
  })

  it('does not check a step that was unchecked when it was removed', async () => {
    const session = aSession(sessionKey('mon', 'morning'), ['m1'])
    const { user, storage } = await startEditing({
      now: at('mon', '07:07'),
      data: ALL_ROUTINES().build(),
      session,
    })
    await removeInSheet(user, 'Ät frukost')

    await user.click(undoButton())
    await user.click(screen.getByRole('button', { name: 'Tillbaka' }))

    // The unchecked step is the current one: it is on the Nu card, not a checkbox in the list.
    expect(screen.getByRole('region', { name: 'Nu' })).toHaveTextContent('Ät frukost')
    expect(readSession(storage)?.checked).not.toContain('m2')
  })
})

describe('copy Monday (89)', () => {
  /** Monday differs from every other day, so that a copy is visible. */
  function weekData() {
    const data = aPersonData()
      .withEndTime('morning', 'tue', '06:50')
      .withEndTime('afternoon', 'tue', '16:00')
      .withEndTime('evening', 'tue', '21:00')
      .withEndTime('morning', 'sat', '09:00')
      .withEndTime('afternoon', 'sat', '15:00')
      .withEndTime('evening', 'sat', '22:00')
      .build()
    data.morning.days[0] = { wake: null, walk: '07:30', drive: '07:45', defaultTransport: 'drive' }
    data.afternoon.endTimes[0] = '17:00'
    data.evening.endTimes[0] = '20:30'
    return data
  }

  const copyButton = () => screen.getByRole('button', { name: COPY_MONDAY_LABEL })

  it.each([{ tab: 'Morgon' }, { tab: 'Eftermiddag' }, { tab: 'Kväll' }])(
    'is shown below "Tider" on the $tab tab',
    async ({ tab }) => {
      const { user } = await startEditing({ data: weekData() })
      await user.click(screen.getByRole('tab', { name: tab }))

      expect(follows(screen.getByRole('group', { name: 'Tider' }), copyButton())).toBe(true)
    },
  )

  it('copies the morning times and the default to Tuesday to Friday and leaves the weekend', async () => {
    const { user, storage } = await startEditing({ data: weekData() })

    await user.click(copyButton())

    const days = readPersonData(storage).morning.days
    for (const index of [1, 2, 3, 4]) {
      expect(days[index]).toEqual({
        wake: null,
        walk: '07:30',
        drive: '07:45',
        defaultTransport: 'drive',
      })
    }
    expect(days[5]?.walk).toBe('09:00')
    expect(days[6]?.walk).toBeNull()
  })

  it.each([
    { tab: 'Eftermiddag', kind: 'afternoon', monday: '17:00', saturday: '15:00' },
    { tab: 'Kväll', kind: 'evening', monday: '20:30', saturday: '22:00' },
  ] as const)('copies the $kind end time of Monday to Tuesday to Friday', async (c) => {
    const { user, storage } = await startEditing({ data: weekData() })
    await user.click(screen.getByRole('tab', { name: c.tab }))

    await user.click(copyButton())

    const times = readPersonData(storage)[c.kind].endTimes
    expect(times.slice(0, 5)).toEqual([c.monday, c.monday, c.monday, c.monday, c.monday])
    expect(times[5]).toBe(c.saturday)
  })

  it('shows the fields of the copied days at once', async () => {
    const { user } = await startEditing({ data: weekData() })
    await user.click(screen.getByRole('tab', { name: 'Eftermiddag' }))

    await user.click(copyButton())

    const tuesday = within(screen.getByRole('group', { name: 'Tider' })).getByLabelText('Tisdag')
    expect(tuesday).toHaveValue('17:00')
  })

  it('shows the toast "Kopierat" with "Ångra"', async () => {
    const { user } = await startEditing({ data: weekData() })

    await user.click(copyButton())

    expect(toast()).toHaveTextContent(COPIED_TEXT)
  })

  it('restores the previous values when "Ångra" is pressed', async () => {
    const { user, storage } = await startEditing({ data: weekData() })
    const before = readPersonData(storage)

    await user.click(copyButton())
    await user.click(undoButton())

    expect(readPersonData(storage)).toEqual(before)
    expect(toast()).toBeNull()
  })

  it('leaves what the other routines hold alone', async () => {
    const { user, storage } = await startEditing({ data: weekData() })
    const before = readPersonData(storage)

    await user.click(copyButton())

    expect(readPersonData(storage).afternoon).toEqual(before.afternoon)
    expect(readPersonData(storage).evening).toEqual(before.evening)
  })

  it('lets a later toast replace it, and then undoes only the later action', async () => {
    const { user, storage } = await startEditing({ data: weekData() })
    await user.click(copyButton())
    const copied = readPersonData(storage)

    await removeInSheet(user, 'Klä på dig')
    await user.click(undoButton())

    expect(readPersonData(storage)).toEqual(copied)
  })
})
