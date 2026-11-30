import { screen, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { ADD_STEP_LABEL, DONE_LABEL, EDIT_STEP_TITLE, OWN_STEP_LABEL } from '@/domain/copy'
import type { PersonData, RoutineKind } from '@/domain/model'
import { aPersonData, aSession, aStep, at, sessionKey, steps } from '@/test/builders'
import {
  changeTime,
  follows,
  nth,
  readPersonData,
  replaceValue,
  restoreEnvironment,
  startApp,
  type StartOptions,
} from '@/test/render-app'

afterEach(restoreEnvironment)

/** The end time field of a weekday under "Tider". On the morning tab every weekday is a group
 * with two fields (criterion 87); these tests use the walking time, which is what the
 * single morning field of iteration 1 wrote. */
function timeField(day: string): HTMLElement {
  const times = within(screen.getByRole('group', { name: 'Tider' }))
  const dayGroup = times.queryByRole('group', { name: day })
  return dayGroup === null
    ? times.getByLabelText(day)
    : within(dayGroup).getByLabelText(/Går själv/, { selector: 'input[type="time"]' })
}

const ALL_ROUTINES = () =>
  aPersonData()
    .withEndTime('morning', 'mon', '07:30')
    .withEndTime('afternoon', 'mon', '17:00')
    .withEndTime('evening', 'mon', '20:30')

const MORNING_NOW = at('mon', '07:07')

/** Starts in the Monday morning window and opens the editing screen on the Morgon tab. */
async function startEditing(overrides: Partial<StartOptions> = {}) {
  const started = startApp({
    now: MORNING_NOW,
    data: ALL_ROUTINES().build(),
    ...overrides,
  })
  await openEditing(started.user)
  return started
}

async function openEditing(user: UserEvent) {
  await user.click(screen.getByRole('button', { name: 'Inställningar' }))
}

async function selectTab(user: UserEvent, name: string) {
  await user.click(screen.getByRole('tab', { name }))
}

/** The row button of a step. Anchored at the start of the name, because every row also has a
 * move handle whose name ends with the step's text (criterion 83). */
const stepButton = (name: RegExp) =>
  screen.getByRole('button', { name: new RegExp(`^${name.source}`) })
const sheet = () => screen.getByRole('dialog', { name: EDIT_STEP_TITLE })
const field = (role: 'textbox' | 'spinbutton', name: string) => screen.getByRole(role, { name })

function storedEndTime(data: PersonData, kind: RoutineKind, dayIndex: number) {
  return kind === 'morning' ? data.morning.days[dayIndex]?.walk : data[kind].endTimes[dayIndex]
}

describe('opening the editing screen (71)', () => {
  it('shows the tabs Morgon, Eftermiddag and Kväll and a Tillbaka button', async () => {
    await startEditing()

    const tabs = within(screen.getByRole('tablist')).getAllByRole('tab')
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Morgon', 'Eftermiddag', 'Kväll'])
    expect(screen.getByRole('button', { name: 'Tillbaka' })).toBeInTheDocument()
  })

  const firstTab = [
    { label: 'the morning window', now: at('mon', '07:07'), tab: 'Morgon' },
    { label: 'the afternoon window', now: at('mon', '16:00'), tab: 'Eftermiddag' },
    { label: 'the evening window', now: at('mon', '20:00'), tab: 'Kväll' },
    { label: 'the rest view', now: at('mon', '12:00'), tab: 'Morgon' },
  ]

  it.each(firstTab)('selects the tab $tab first when opened from $label', async (c) => {
    await startEditing({ now: c.now })

    expect(screen.getByRole('tab', { name: c.tab })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getAllByRole('tab', { selected: true })).toHaveLength(1)
  })

  it('switches to another routine when its tab is pressed', async () => {
    const { user } = await startEditing()

    await selectTab(user, 'Kväll')

    expect(screen.getByRole('tab', { name: 'Kväll' })).toHaveAttribute('aria-selected', 'true')
    expect(stepButton(/Pyjamas på/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Klä på dig/ })).not.toBeInTheDocument()
  })
})

describe('listing steps (72)', () => {
  it('lists the steps in stored order with their minutes', async () => {
    await startEditing()

    const rows = screen.getAllByRole('button', { name: /^(Klä på dig|Ät frukost)/ })
    expect(rows).toHaveLength(2)
    expect(nth(rows, 0)).toHaveAccessibleName(/Klä på dig/)
    expect(nth(rows, 0)).toHaveAccessibleName(/5/)
    expect(nth(rows, 1)).toHaveAccessibleName(/Ät frukost/)
    expect(nth(rows, 1)).toHaveAccessibleName(/15/)
  })

  it('shows "+ Lägg till" and then the Tider section after the steps', async () => {
    await startEditing()

    const add = screen.getByRole('button', { name: '+ Lägg till' })
    const times = screen.getByRole('group', { name: 'Tider' })
    expect(follows(stepButton(/Ät frukost/), add)).toBe(true)
    expect(follows(add, times)).toBe(true)
  })

  it('shows "+ Lägg till" and Tider for a routine without steps', async () => {
    await startEditing({ data: ALL_ROUTINES().withSteps('morning', []).build() })

    expect(screen.getByRole('button', { name: '+ Lägg till' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Tider' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Klä på dig/ })).not.toBeInTheDocument()
  })
})

describe('the step sheet (73)', () => {
  it('opens a sheet with the fields of a step when it is pressed', async () => {
    const { user } = await startEditing()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Text' })).not.toBeInTheDocument()

    await user.click(stepButton(/Klä på dig/))

    expect(sheet()).toBeInTheDocument()
    expect(stepButton(/Klä på dig/)).not.toHaveAttribute('aria-expanded')
    expect(field('textbox', 'Emoji')).toHaveValue('👕')
    expect(field('textbox', 'Text')).toHaveValue('Klä på dig')
    expect(field('spinbutton', 'Minuter')).toHaveValue(5)
    expect(screen.getByRole('button', { name: 'Minska minuter' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Öka minuter' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Ta bort' })).toBeInTheDocument()
  })

  it('closes the sheet when Klar is pressed', async () => {
    const { user } = await startEditing()
    await user.click(stepButton(/Klä på dig/))

    await user.click(within(sheet()).getByRole('button', { name: DONE_LABEL }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'Text' })).not.toBeInTheDocument()
  })

  it('shows the fields of the step that was pressed, never those of an earlier one', async () => {
    const { user } = await startEditing()
    await user.click(stepButton(/Klä på dig/))
    await user.click(within(sheet()).getByRole('button', { name: DONE_LABEL }))

    await user.click(stepButton(/Ät frukost/))

    expect(screen.getAllByRole('textbox', { name: 'Text' })).toHaveLength(1)
    expect(field('textbox', 'Text')).toHaveValue('Ät frukost')
  })

  it('disables Minska minuter at 1 minute', async () => {
    const short = aStep().withId('s1').withText('Kort').withMinutes(1).build()
    const { user } = await startEditing({
      data: ALL_ROUTINES().withSteps('morning', [short]).build(),
    })

    await user.click(stepButton(/Kort/))

    expect(screen.getByRole('button', { name: 'Minska minuter' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Öka minuter' })).toBeEnabled()
  })

  it('disables Öka minuter at 60 minutes', async () => {
    const long = aStep().withId('s1').withText('Långt').withMinutes(60).build()
    const { user } = await startEditing({
      data: ALL_ROUTINES().withSteps('morning', [long]).build(),
    })

    await user.click(stepButton(/Långt/))

    expect(screen.getByRole('button', { name: 'Öka minuter' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Minska minuter' })).toBeEnabled()
  })

  it('saves a text change on input without any save button', async () => {
    const { user, storage } = await startEditing()
    await user.click(stepButton(/Klä på dig/))

    await user.type(field('textbox', 'Text'), '!')

    expect(readPersonData(storage).morning.steps[0]?.text).toBe('Klä på dig!')
  })

  it('saves a replaced text', async () => {
    const { user, storage } = await startEditing()
    await user.click(stepButton(/Klä på dig/))

    await replaceValue(user, field('textbox', 'Text'), 'Ta på kläder')

    expect(readPersonData(storage).morning.steps[0]?.text).toBe('Ta på kläder')
    await user.click(within(sheet()).getByRole('button', { name: DONE_LABEL }))
    expect(stepButton(/Ta på kläder/)).toBeInTheDocument()
  })

  it('saves a replaced emoji', async () => {
    const { user, storage } = await startEditing()
    await user.click(stepButton(/Klä på dig/))

    await replaceValue(user, field('textbox', 'Emoji'), '🧦')

    expect(readPersonData(storage).morning.steps[0]?.emoji).toBe('🧦')
  })

  it('saves minutes typed into the numeric field', async () => {
    const { user, storage } = await startEditing()
    await user.click(stepButton(/Klä på dig/))

    await replaceValue(user, field('spinbutton', 'Minuter'), '12')

    expect(readPersonData(storage).morning.steps[0]?.minutes).toBe(12)
  })

  it('saves one more minute when Öka minuter is pressed', async () => {
    const { user, storage } = await startEditing()
    await user.click(stepButton(/Klä på dig/))

    await user.click(screen.getByRole('button', { name: 'Öka minuter' }))

    expect(readPersonData(storage).morning.steps[0]?.minutes).toBe(6)
    expect(field('spinbutton', 'Minuter')).toHaveValue(6)
  })

  it('saves one minute less when Minska minuter is pressed', async () => {
    const { user, storage } = await startEditing()
    await user.click(stepButton(/Klä på dig/))

    await user.click(screen.getByRole('button', { name: 'Minska minuter' }))

    expect(readPersonData(storage).morning.steps[0]?.minutes).toBe(4)
  })
})

describe('invalid values (74)', () => {
  const invalidTexts = [
    { label: 'empty text', value: '' },
    { label: 'blank text', value: '   ' },
    { label: 'text longer than 30 characters', value: 'x'.repeat(31) },
  ]

  it.each(invalidTexts)('does not save $label and explains what is allowed', async (c) => {
    const { user, storage } = await startEditing()
    await user.click(stepButton(/Klä på dig/))

    await replaceValue(user, field('textbox', 'Text'), c.value)

    expect(readPersonData(storage).morning.steps[0]?.text).toBe('Klä på dig')
    expect(field('textbox', 'Text')).toHaveAttribute('aria-invalid', 'true')
    expect(field('textbox', 'Text')).toHaveAccessibleDescription('Skriv 1–30 tecken')
  })

  const invalidEmojis = [
    { label: 'a letter', value: 'a' },
    { label: 'two emoji', value: '👕👕' },
    { label: 'empty emoji', value: '' },
  ]

  it.each(invalidEmojis)(
    'does not save $label as emoji and explains what is allowed',
    async (c) => {
      const { user, storage } = await startEditing()
      await user.click(stepButton(/Klä på dig/))

      await replaceValue(user, field('textbox', 'Emoji'), c.value)

      expect(readPersonData(storage).morning.steps[0]?.emoji).toBe('👕')
      expect(field('textbox', 'Emoji')).toHaveAttribute('aria-invalid', 'true')
      expect(field('textbox', 'Emoji')).toHaveAccessibleDescription('Välj en emoji')
    },
  )

  const invalidMinutes = [
    { label: '0 minutes', value: '0' },
    { label: '61 minutes', value: '61' },
    { label: 'empty minutes', value: '' },
  ]

  it.each(invalidMinutes)('does not save $label and explains what is allowed', async (c) => {
    const { user, storage } = await startEditing()
    await user.click(stepButton(/Klä på dig/))

    await replaceValue(user, field('spinbutton', 'Minuter'), c.value)

    expect(readPersonData(storage).morning.steps[0]?.minutes).toBe(5)
    expect(field('spinbutton', 'Minuter')).toHaveAttribute('aria-invalid', 'true')
    expect(field('spinbutton', 'Minuter')).toHaveAccessibleDescription('1–60 minuter')
  })

  it('shows the stored text again and drops the message when an invalid text field loses focus', async () => {
    const { user } = await startEditing()
    await user.click(stepButton(/Klä på dig/))
    await replaceValue(user, field('textbox', 'Text'), '')
    expect(screen.getByText('Skriv 1–30 tecken')).toBeInTheDocument()

    await user.tab()

    expect(field('textbox', 'Text')).toHaveValue('Klä på dig')
    expect(field('textbox', 'Text')).not.toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByText('Skriv 1–30 tecken')).not.toBeInTheDocument()
  })

  it('shows the stored minutes again when an invalid minutes field loses focus', async () => {
    const { user } = await startEditing()
    await user.click(stepButton(/Klä på dig/))
    await replaceValue(user, field('spinbutton', 'Minuter'), '61')
    expect(screen.getByText('1–60 minuter')).toBeInTheDocument()

    await user.tab()

    expect(field('spinbutton', 'Minuter')).toHaveValue(5)
    expect(screen.queryByText('1–60 minuter')).not.toBeInTheDocument()
  })

  it('shows the stored emoji again when an invalid emoji field loses focus', async () => {
    const { user } = await startEditing()
    await user.click(stepButton(/Klä på dig/))
    await replaceValue(user, field('textbox', 'Emoji'), 'a')
    expect(screen.getByText('Välj en emoji')).toBeInTheDocument()

    await user.tab()

    expect(field('textbox', 'Emoji')).toHaveValue('👕')
    expect(screen.queryByText('Välj en emoji')).not.toBeInTheDocument()
  })
})

describe('adding a step (76, 77, 80)', () => {
  it('appends a default step, opens its sheet and focuses its text field', async () => {
    const { user, storage } = await startEditing()

    await user.click(screen.getByRole('button', { name: ADD_STEP_LABEL }))
    await user.click(screen.getByRole('button', { name: OWN_STEP_LABEL }))

    const text = field('textbox', 'Text')
    expect(sheet()).toBeInTheDocument()
    expect(text).toHaveValue('Nytt steg')
    expect(text).toHaveFocus()
    expect(field('textbox', 'Emoji')).toHaveValue('⭐')
    expect(field('spinbutton', 'Minuter')).toHaveValue(5)

    const stored = readPersonData(storage).morning.steps
    expect(stored).toHaveLength(3)
    const added = nth(stored, 2)
    expect(added).toMatchObject({
      emoji: '⭐',
      text: 'Nytt steg',
      minutes: 5,
      days: [true, true, true, true, true, true, true],
    })
    expect(added.catalogId).toBeUndefined()
    expect(new Set(stored.map((step) => step.id)).size).toBe(3)
  })

  it('shows only the fields of the new step after a step that was open was closed', async () => {
    const { user } = await startEditing()
    await user.click(stepButton(/Klä på dig/))
    await user.click(within(sheet()).getByRole('button', { name: DONE_LABEL }))

    await user.click(screen.getByRole('button', { name: ADD_STEP_LABEL }))
    await user.click(screen.getByRole('button', { name: OWN_STEP_LABEL }))

    expect(screen.getAllByRole('textbox', { name: 'Text' })).toHaveLength(1)
    expect(field('textbox', 'Text')).toHaveValue('Nytt steg')
  })

  it('disables "+ Lägg till" and shows "Max 30 steg" at 30 steps', async () => {
    await startEditing({ data: ALL_ROUTINES().withSteps('morning', steps(30)).build() })

    expect(screen.getByRole('button', { name: '+ Lägg till' })).toBeDisabled()
    expect(screen.getByText('Max 30 steg')).toBeInTheDocument()
  })

  it('keeps "+ Lägg till" enabled and hides the limit text below 30 steps', async () => {
    await startEditing({ data: ALL_ROUTINES().withSteps('morning', steps(29)).build() })

    expect(screen.getByRole('button', { name: '+ Lägg till' })).toBeEnabled()
    expect(screen.queryByText('Max 30 steg')).not.toBeInTheDocument()
  })

  it('does not add a 31st step', async () => {
    const { user, storage } = await startEditing({
      data: ALL_ROUTINES().withSteps('morning', steps(30)).build(),
    })

    await user.click(screen.getByRole('button', { name: '+ Lägg till' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(readPersonData(storage).morning.steps).toHaveLength(30)
  })
})

describe('removing a step (79)', () => {
  const threeSteps = () => ALL_ROUTINES().withSteps('morning', steps(3)).build()

  it('removes the step at once', async () => {
    const { user, storage } = await startEditing({ data: threeSteps() })
    await user.click(stepButton(/steg 1/))

    await user.click(screen.getByRole('button', { name: 'Ta bort' }))

    expect(screen.queryByRole('button', { name: /^steg 1/ })).not.toBeInTheDocument()
    expect(readPersonData(storage).morning.steps.map((step) => step.text)).toEqual([
      'steg 2',
      'steg 3',
    ])
  })

  it('moves focus to the following step when a step in the middle is removed', async () => {
    const { user } = await startEditing({ data: threeSteps() })
    await user.click(stepButton(/steg 2/))

    await user.click(screen.getByRole('button', { name: 'Ta bort' }))

    expect(stepButton(/steg 3/)).toHaveFocus()
  })

  it('moves focus to the following step when the first step is removed', async () => {
    const { user } = await startEditing({ data: threeSteps() })
    await user.click(stepButton(/steg 1/))

    await user.click(screen.getByRole('button', { name: 'Ta bort' }))

    expect(stepButton(/steg 2/)).toHaveFocus()
  })

  it('moves focus to "+ Lägg till" when the last step is removed', async () => {
    const { user } = await startEditing({ data: threeSteps() })
    await user.click(stepButton(/steg 3/))

    await user.click(screen.getByRole('button', { name: 'Ta bort' }))

    expect(screen.getByRole('button', { name: '+ Lägg till' })).toHaveFocus()
  })
})

describe('end times (87)', () => {
  const kinds: {
    kind: RoutineKind
    tab: string
    heading: string
    valid: string
    low: string
    high: string
    message: string
  }[] = [
    {
      kind: 'morning',
      tab: 'Morgon',
      heading: 'Iväg',
      valid: '07:45',
      low: '05:00',
      high: '13:00',
      message: 'Välj en tid mellan 05:01 och 12:59',
    },
    {
      kind: 'afternoon',
      tab: 'Eftermiddag',
      heading: 'Klart',
      valid: '17:45',
      low: '13:00',
      high: '19:01',
      message: 'Välj en tid mellan 13:01 och 19:00',
    },
    {
      kind: 'evening',
      tab: 'Kväll',
      heading: 'Släck',
      valid: '21:15',
      low: '19:00',
      // After midnight: no HH:MM is above the allowed 23:59, and times past midnight are out.
      high: '00:30',
      message: 'Välj en tid mellan 19:01 och 23:59',
    },
  ]

  async function startOnTab(tab: string) {
    const started = await startEditing()
    if (tab !== 'Morgon') await selectTab(started.user, tab)
    return started
  }

  const days = ['Måndag', 'Tisdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lördag', 'Söndag']

  it.each(kinds)('shows the heading $heading and seven time fields on the $tab tab', async (c) => {
    await startOnTab(c.tab)

    const group = screen.getByRole('group', { name: 'Tider' })
    expect(within(group).getByRole('heading', { name: c.heading })).toBeInTheDocument()
    for (const day of days) {
      expect(timeField(day)).toHaveAttribute('type', 'time')
    }
  })

  it.each(kinds)(
    'shows the stored $kind end time and an empty field for days without one',
    async (c) => {
      await startOnTab(c.tab)

      expect(timeField('Måndag')).toHaveValue(
        { morning: '07:30', afternoon: '17:00', evening: '20:30' }[c.kind],
      )
      expect(timeField('Tisdag')).toHaveValue('')
    },
  )

  it.each(kinds)('saves a valid $kind end time on change', async (c) => {
    const { storage } = await startOnTab(c.tab)

    changeTime(timeField('Tisdag'), c.valid)

    expect(storedEndTime(readPersonData(storage), c.kind, 1)).toBe(c.valid)
  })

  it.each(kinds)('stores null when the $kind field is emptied', async (c) => {
    const { storage } = await startOnTab(c.tab)

    changeTime(timeField('Måndag'), '')

    expect(storedEndTime(readPersonData(storage), c.kind, 0)).toBeNull()
  })

  const outOfRange = kinds.flatMap((c) => [
    { ...c, label: `${c.kind} ${c.low}`, value: c.low },
    { ...c, label: `${c.kind} ${c.high}`, value: c.high },
  ])

  it.each(outOfRange)('does not save $label and explains the allowed range', async (c) => {
    const { storage } = await startOnTab(c.tab)
    const before = storedEndTime(readPersonData(storage), c.kind, 0)

    changeTime(timeField('Måndag'), c.value)

    expect(storedEndTime(readPersonData(storage), c.kind, 0)).toBe(before)
    expect(timeField('Måndag')).toHaveAttribute('aria-invalid', 'true')
    expect(timeField('Måndag')).toHaveAccessibleDescription(c.message)
  })

  it('shows the stored end time again and drops the message when an invalid time field loses focus', async () => {
    const { user } = await startOnTab('Morgon')
    changeTime(timeField('Måndag'), '05:00')
    expect(screen.getByText('Välj en tid mellan 05:01 och 12:59')).toBeInTheDocument()

    await user.click(timeField('Måndag'))
    await user.tab()

    expect(timeField('Måndag')).toHaveValue('07:30')
    expect(screen.queryByText('Välj en tid mellan 05:01 och 12:59')).not.toBeInTheDocument()
  })

  it('writes the morning field to walk and leaves drive and defaultTransport untouched', async () => {
    const data = ALL_ROUTINES().build()
    data.morning.days[0] = { wake: null, walk: '07:30', drive: '07:45', defaultTransport: 'drive' }
    const { storage } = await startEditing({ data })
    expect(timeField('Måndag')).toHaveValue('07:30')

    changeTime(timeField('Måndag'), '07:20')

    expect(readPersonData(storage).morning.days[0]).toEqual({
      wake: null,
      walk: '07:20',
      drive: '07:45',
      defaultTransport: 'drive',
    })
  })

  it('keeps drive and defaultTransport when the morning field is emptied', async () => {
    const data = ALL_ROUTINES().build()
    data.morning.days[0] = { wake: null, walk: '07:30', drive: '07:45', defaultTransport: 'drive' }
    const { storage } = await startEditing({ data })

    changeTime(timeField('Måndag'), '')

    expect(readPersonData(storage).morning.days[0]).toEqual({
      wake: null,
      walk: null,
      drive: '07:45',
      defaultTransport: 'drive',
    })
  })
})

describe('going back (86)', () => {
  it('returns to the Nu view', async () => {
    const { user } = await startEditing()

    await user.click(screen.getByRole('button', { name: 'Tillbaka' }))

    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 1, name: 'Morgon · Iväg 07:30' }),
    ).toBeInTheDocument()
  })

  it('shows an edited step text in the Nu view at once', async () => {
    const { user } = await startEditing()
    await user.click(stepButton(/Klä på dig/))
    await replaceValue(user, field('textbox', 'Text'), 'Ta på kläder')
    await user.click(within(sheet()).getByRole('button', { name: DONE_LABEL }))

    await user.click(screen.getByRole('button', { name: 'Tillbaka' }))

    expect(screen.getByRole('region', { name: 'Nu' })).toHaveTextContent('Ta på kläder')
  })

  it('shows an edited end time in the header at once', async () => {
    const { user } = await startEditing()
    changeTime(timeField('Måndag'), '07:50')

    await user.click(screen.getByRole('button', { name: 'Tillbaka' }))

    expect(
      screen.getByRole('heading', { level: 1, name: 'Morgon · Iväg 07:50' }),
    ).toBeInTheDocument()
    expect(screen.getByText('43 min kvar')).toBeInTheDocument()
  })

  it('shows a routine that got an end time in editing instead of the rest view', async () => {
    const { user } = await startEditing({ now: at('mon', '13:30'), data: aPersonData().build() })
    await selectTab(user, 'Eftermiddag')
    changeTime(timeField('Måndag'), '17:00')

    await user.click(screen.getByRole('button', { name: 'Tillbaka' }))

    expect(
      screen.getByRole('heading', { level: 1, name: 'Eftermiddag · Klart 17:00' }),
    ).toBeInTheDocument()
  })

  it('still has the changes after a reload, back in the Nu view', async () => {
    const { user, reload } = await startEditing()
    await user.click(stepButton(/Klä på dig/))
    await replaceValue(user, field('textbox', 'Text'), 'Ta på kläder')
    await user.click(within(sheet()).getByRole('button', { name: DONE_LABEL }))
    changeTime(timeField('Måndag'), '07:50')
    await user.click(screen.getByRole('button', { name: 'Tillbaka' }))

    reload()

    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 1, name: 'Morgon · Iväg 07:50' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Nu' })).toHaveTextContent('Ta på kläder')
  })
})

describe('removing steps that were checked or unchecked (85)', () => {
  const session = () => aSession(sessionKey('mon', 'morning'), ['m1'])

  async function removeStep(user: UserEvent, name: RegExp) {
    await user.click(stepButton(name))
    await user.click(screen.getByRole('button', { name: 'Ta bort' }))
  }

  it('shows the celebration without confetti when the only unchecked step is removed', async () => {
    const { user } = await startEditing({ data: ALL_ROUTINES().build(), session: session() })

    await removeStep(user, /Ät frukost/)
    await user.click(screen.getByRole('button', { name: 'Tillbaka' }))

    expect(
      screen.getByRole('heading', { level: 2, name: 'Allt klart! Bra jobbat 🌟' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'Konfetti', hidden: true })).not.toBeInTheDocument()
  })

  it('shows the next unchecked step when a checked step is removed', async () => {
    const { user } = await startEditing({ data: ALL_ROUTINES().build(), session: session() })

    await removeStep(user, /Klä på dig/)
    await user.click(screen.getByRole('button', { name: 'Tillbaka' }))

    expect(screen.getByRole('region', { name: 'Nu' })).toHaveTextContent('Ät frukost')
  })

  it('shows the rest view when every step of the open routine is removed', async () => {
    const { user } = await startEditing()

    await removeStep(user, /Klä på dig/)
    await removeStep(user, /Ät frukost/)
    await user.click(screen.getByRole('button', { name: 'Tillbaka' }))

    expect(screen.getByText('Ingen rutin just nu 🌿')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Nu' })).not.toBeInTheDocument()
  })

  it('ignores stored check-offs for steps that no longer exist', () => {
    const stale = aSession(sessionKey('mon', 'morning'), ['m1', 'removed-step'])

    startApp({ now: MORNING_NOW, data: ALL_ROUTINES().build(), session: stale })

    expect(screen.getByRole('region', { name: 'Nu' })).toHaveTextContent('Ät frukost')
    expect(
      screen.queryByRole('heading', { name: 'Allt klart! Bra jobbat 🌟' }),
    ).not.toBeInTheDocument()
  })
})
