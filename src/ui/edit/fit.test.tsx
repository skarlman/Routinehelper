import { screen, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import {
  COPY_MONDAY_LABEL,
  DONE_LABEL,
  EDIT_STEP_TITLE,
  fitLineText,
  TRANSPORT_FIELD,
  UNDO_LABEL,
  unfitDaysText,
  unfitText,
  WAKE_FIELD,
} from '@/domain/copy'
import type { PersonData, Weekday } from '@/domain/model'
import { aPersonData, aStep, at } from '@/test/builders'
import {
  changeTime,
  follows,
  readPersonData,
  replaceValue,
  restoreEnvironment,
  startApp,
} from '@/test/render-app'

afterEach(restoreEnvironment)

const TIME_INPUT = { selector: 'input[type="time"]' }
const MON: Weekday = 0
const TUE: Weekday = 1

/** A morning of "Strumpor" (10 min) and "Frukost" (20 min): 30 minutes of work. */
const morningSteps = () => [
  aStep().withId('s1').withText('Strumpor').withMinutes(10).build(),
  aStep().withId('s2').withText('Frukost').withMinutes(20).build(),
]
const base = () => aPersonData().withSteps('morning', morningSteps())

async function startEditing(data: PersonData, tab?: 'Eftermiddag' | 'Kväll') {
  const started = startApp({ now: at('mon', '12:00'), data })
  await started.user.click(screen.getByRole('button', { name: 'Inställningar' }))
  if (tab !== undefined) await started.user.click(screen.getByRole('tab', { name: tab }))
  return started
}

const times = () => within(screen.getByRole('group', { name: 'Tider' }))
const dayGroup = (day: string) => within(times().getByRole('group', { name: day }))
const wakeField = (day: string) =>
  dayGroup(day).getByLabelText(WAKE_FIELD.label, { exact: false, ...TIME_INPUT })
const walkField = (day: string) =>
  dayGroup(day).getByLabelText(TRANSPORT_FIELD.walk.label, { exact: false, ...TIME_INPUT })
const driveField = (day: string) =>
  dayGroup(day).getByLabelText(TRANSPORT_FIELD.drive.label, { exact: false, ...TIME_INPUT })
/** The field of a weekday on the afternoon and evening tabs. */
const dayField = (day: string) => times().getByLabelText(day, TIME_INPUT)
const stepButton = (name: RegExp) =>
  screen.getByRole('button', { name: new RegExp(`^${name.source}`) })

/** The elements an input names with aria-describedby. */
function describedBy(input: HTMLElement): HTMLElement[] {
  return (input.getAttribute('aria-describedby') ?? '')
    .split(/\s+/)
    .filter((id) => id !== '')
    .map((id) => document.getElementById(id))
    .filter((element): element is HTMLElement => element !== null)
}

const describedByText = (input: HTMLElement, text: string) =>
  describedBy(input).find((element) => element.textContent.includes(text))

/** The first button in the open tab. With no notice at the top it belongs to a step row. */
const firstButtonOfPanel = () => {
  const [first] = within(screen.getByRole('tabpanel')).getAllByRole('button')
  if (first === undefined) throw new Error('no button in the tab')
  return first
}

const tabNotice = (weekdays: Weekday[]) => {
  const text = unfitDaysText(weekdays)
  return screen.queryByRole('button', { name: (name) => name.includes(text) })
}

describe('the wake-up field (88)', () => {
  it('is shown once for every weekday of the morning, above the two transport times', async () => {
    await startEditing(base().build())

    for (const day of ['Måndag', 'Tisdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lördag', 'Söndag']) {
      expect(wakeField(day)).toHaveAttribute('type', 'time')
      expect(follows(wakeField(day), walkField(day))).toBe(true)
      expect(follows(wakeField(day), driveField(day))).toBe(true)
    }
  })

  it('shows the stored wake-up time and an empty field where there is none', async () => {
    await startEditing(base().withWake('mon', '06:30').build())

    expect(wakeField('Måndag')).toHaveValue('06:30')
    expect(wakeField('Tisdag')).toHaveValue('')
  })

  it('saves a valid wake-up time for that weekday only', async () => {
    const { storage } = await startEditing(base().build())

    changeTime(wakeField('Tisdag'), '06:45')

    const days = readPersonData(storage).morning.days
    expect(days[TUE]?.wake).toBe('06:45')
    expect(days[MON]?.wake).toBeNull()
  })

  it('keeps the walking and ride times when the wake-up time is saved', async () => {
    const data = base().withEndTime('morning', 'mon', '07:30').withDrive('mon', '07:45').build()
    const { storage } = await startEditing(data)

    changeTime(wakeField('Måndag'), '06:45')

    expect(readPersonData(storage).morning.days[MON]).toMatchObject({
      wake: '06:45',
      walk: '07:30',
      drive: '07:45',
    })
  })

  it.each(['04:59', '13:00'])(
    'does not save %s and says that the time is not allowed',
    async (value) => {
      const { storage } = await startEditing(base().withWake('mon', '06:30').build())

      changeTime(wakeField('Måndag'), value)

      expect(readPersonData(storage).morning.days[MON]?.wake).toBe('06:30')
      expect(wakeField('Måndag')).toHaveAttribute('aria-invalid', 'true')
      expect(wakeField('Måndag')).toHaveAccessibleDescription(/\S/)
    },
  )

  it('saves null when the field is emptied', async () => {
    const { storage } = await startEditing(base().withWake('mon', '06:30').build())

    changeTime(wakeField('Måndag'), '')

    expect(readPersonData(storage).morning.days[MON]?.wake).toBeNull()
  })

  it('is not shown on the afternoon and evening tabs', async () => {
    await startEditing(base().build(), 'Eftermiddag')

    expect(screen.queryByLabelText(WAKE_FIELD.label, { exact: false })).not.toBeInTheDocument()
  })

  it('is copied with the rest of Monday by "Kopiera måndag till alla vardagar"', async () => {
    const data = base().withEndTime('morning', 'mon', '07:30').withWake('mon', '06:40').build()
    const { user, storage } = await startEditing(data)

    await user.click(screen.getByRole('button', { name: COPY_MONDAY_LABEL }))

    const days = readPersonData(storage).morning.days
    for (const index of [1, 2, 3, 4]) expect(days[index]?.wake).toBe('06:40')
    expect(days[5]?.wake).toBeNull()
    expect(wakeField('Torsdag')).toHaveValue('06:40')
  })

  it('is restored by "Ångra" after the copy', async () => {
    const data = base()
      .withEndTime('morning', 'mon', '07:30')
      .withWake('mon', '06:40')
      .withWake('wed', '06:10')
      .build()
    const { user, storage } = await startEditing(data)
    await user.click(screen.getByRole('button', { name: COPY_MONDAY_LABEL }))

    await user.click(screen.getByRole('button', { name: UNDO_LABEL }))

    expect(readPersonData(storage).morning.days.map((day) => day.wake)).toEqual(
      data.morning.days.map((day) => day.wake),
    )
    expect(wakeField('Onsdag')).toHaveValue('06:10')
  })
})

describe('the quiet line under an end time (90)', () => {
  it('shows the work and the latest start under a set walking time', async () => {
    await startEditing(base().withEndTime('morning', 'mon', '07:30').build())

    expect(dayGroup('Måndag').getByText(fitLineText(30, '07:00'))).toBeInTheDocument()
  })

  it('shows a line under each set transport time, each with its own latest start', async () => {
    const data = base().withEndTime('morning', 'mon', '07:30').withDrive('mon', '07:50').build()
    await startEditing(data)

    expect(dayGroup('Måndag').getByText(fitLineText(30, '07:00'))).toBeInTheDocument()
    expect(dayGroup('Måndag').getByText(fitLineText(30, '07:20'))).toBeInTheDocument()
  })

  it('shows the line when the day has a wake-up time that leaves room', async () => {
    const data = base().withEndTime('morning', 'mon', '07:30').withWake('mon', '06:30').build()
    await startEditing(data)

    expect(dayGroup('Måndag').getByText(fitLineText(30, '07:00'))).toBeInTheDocument()
  })

  it('shows no line for a weekday with no end time, with or without a wake-up time', async () => {
    await startEditing(
      base().withEndTime('morning', 'mon', '07:30').withWake('tue', '06:30').build(),
    )

    // Nothing but labels is left in the weekday's card: no minutes and no times.
    expect(screen.getByRole('group', { name: 'Tisdag' }).textContent).not.toMatch(/\d/)
    expect(screen.getByRole('group', { name: 'Onsdag' }).textContent).not.toMatch(/\d/)
  })

  it('shows no line for a weekday where no step is active', async () => {
    const steps = [aStep().withText('Strumpor').withMinutes(10).onDays('mon').build()]
    const data = aPersonData()
      .withSteps('morning', steps)
      .withEndTime('morning', ['mon', 'tue'], '07:30')
      .withWake('tue', '06:00')
      .build()
    await startEditing(data)

    expect(dayGroup('Måndag').getByText(fitLineText(10, '07:20'))).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Tisdag' }).textContent).not.toMatch(/\d/)
  })

  it('follows a change of the end time at once', async () => {
    await startEditing(base().withEndTime('morning', 'mon', '07:30').build())

    changeTime(walkField('Måndag'), '08:00')

    expect(dayGroup('Måndag').getByText(fitLineText(30, '07:30'))).toBeInTheDocument()
    expect(dayGroup('Måndag').queryByText(fitLineText(30, '07:00'))).not.toBeInTheDocument()
  })

  it('appears when an empty end time is filled in and goes when it is emptied', async () => {
    await startEditing(base().build())
    expect(dayGroup('Onsdag').queryByText(fitLineText(30, '07:00'))).not.toBeInTheDocument()

    changeTime(walkField('Onsdag'), '07:30')
    expect(dayGroup('Onsdag').getByText(fitLineText(30, '07:00'))).toBeInTheDocument()

    changeTime(walkField('Onsdag'), '')
    expect(dayGroup('Onsdag').queryByText(fitLineText(30, '07:00'))).not.toBeInTheDocument()
  })

  async function editFrukost(user: UserEvent, change: () => Promise<void>) {
    await user.click(stepButton(/Frukost/))
    await change()
    await user.click(
      within(screen.getByRole('dialog', { name: EDIT_STEP_TITLE })).getByRole('button', {
        name: DONE_LABEL,
      }),
    )
  }

  it('follows a change of the minutes of a step', async () => {
    const { user } = await startEditing(base().withEndTime('morning', 'mon', '07:30').build())

    await editFrukost(user, () =>
      replaceValue(user, screen.getByRole('spinbutton', { name: 'Minuter' }), '30'),
    )

    expect(dayGroup('Måndag').getByText(fitLineText(40, '06:50'))).toBeInTheDocument()
  })

  it('follows a step being switched off for the weekday', async () => {
    const { user } = await startEditing(base().withEndTime('morning', 'mon', '07:30').build())

    await editFrukost(user, () =>
      user.click(
        within(screen.getByRole('dialog', { name: EDIT_STEP_TITLE })).getByRole('button', {
          name: 'Måndag',
        }),
      ),
    )

    expect(dayGroup('Måndag').getByText(fitLineText(10, '07:20'))).toBeInTheDocument()
  })

  it('follows a step being removed', async () => {
    const { user } = await startEditing(base().withEndTime('morning', 'mon', '07:30').build())

    // "Ta bort" closes the sheet itself: there is no "Klar" to press afterwards.
    await user.click(stepButton(/Frukost/))
    await user.click(
      within(screen.getByRole('dialog', { name: EDIT_STEP_TITLE })).getByRole('button', {
        name: 'Ta bort',
      }),
    )

    expect(dayGroup('Måndag').getByText(fitLineText(10, '07:20'))).toBeInTheDocument()
  })

  it('is shown under the afternoon end times', async () => {
    const steps = [aStep().withMinutes(15).build(), aStep().withMinutes(20).build()]
    const data = aPersonData()
      .withSteps('afternoon', steps)
      .withEndTime('afternoon', 'mon', '17:00')
      .build()
    await startEditing(data, 'Eftermiddag')

    expect(times().getByText(fitLineText(35, '16:25'))).toBeInTheDocument()
  })

  it('is shown under the evening end times', async () => {
    const data = aPersonData()
      .withSteps('evening', [aStep().withMinutes(30).build()])
      .withEndTime('evening', 'mon', '21:00')
      .build()
    await startEditing(data, 'Kväll')

    expect(times().getByText(fitLineText(30, '20:30'))).toBeInTheDocument()
  })

  it('is shown only under the afternoon fields that have a time', async () => {
    const data = aPersonData()
      .withSteps('afternoon', [aStep().withMinutes(15).build()])
      .withEndTime('afternoon', 'mon', '17:00')
      .build()
    await startEditing(data, 'Eftermiddag')

    expect(times().getAllByText(fitLineText(15, '16:45'))).toHaveLength(1)
  })
})

describe('the notice when a time does not fit (91, 93, 94)', () => {
  const tight = () => base().withEndTime('morning', 'mon', '07:30').withWake('mon', '07:15').build()
  const notice = unfitText({
    kind: 'morning',
    work: 30,
    start: '07:15',
    end: '07:30',
    available: 15,
  })

  it('replaces the quiet line with a notice that states the numbers and is tied to its field with aria-describedby', async () => {
    await startEditing(tight())

    expect(describedByText(walkField('Måndag'), notice)).toBeVisible()
    expect(dayGroup('Måndag').queryByText(fitLineText(30, '07:00'))).not.toBeInTheDocument()
  })

  it('has an icon as well as text', async () => {
    await startEditing(tight())

    const element = describedByText(walkField('Måndag'), notice)
    expect(element?.querySelector('svg')).not.toBeNull()
    expect(element?.textContent.trim().length).toBeGreaterThan(0)
  })

  it('is not an error message: the field is not invalid', async () => {
    await startEditing(tight())

    expect(walkField('Måndag')).not.toHaveAttribute('aria-invalid', 'true')
  })

  it('goes away, and the quiet line comes back, when the wake-up time is made earlier', async () => {
    await startEditing(tight())

    changeTime(wakeField('Måndag'), '06:30')

    expect(describedByText(walkField('Måndag'), notice)).toBeUndefined()
    expect(dayGroup('Måndag').getByText(fitLineText(30, '07:00'))).toBeInTheDocument()
  })

  it('checks each transport time on its own: the walking time does not fit, the ride time does', async () => {
    const data = base()
      .withEndTime('morning', 'mon', '07:20')
      .withDrive('mon', '07:45')
      .withWake('mon', '07:00')
      .build()
    await startEditing(data)

    expect(
      describedByText(
        walkField('Måndag'),
        unfitText({ kind: 'morning', work: 30, start: '07:00', end: '07:20', available: 20 }),
      ),
    ).toBeDefined()
    expect(dayGroup('Måndag').getByText(fitLineText(30, '07:15'))).toBeInTheDocument()
    expect(
      describedByText(
        driveField('Måndag'),
        unfitText({ kind: 'morning', work: 30, start: '07:00', end: '07:20', available: 20 }),
      ),
    ).toBeUndefined()
  })

  it('shows the notice once for a weekday where neither time fits: under the earliest one', async () => {
    const data = base()
      .withEndTime('morning', 'mon', '07:25')
      .withDrive('mon', '07:20')
      .withWake('mon', '07:00')
      .build()
    await startEditing(data)

    const early = unfitText({
      kind: 'morning',
      work: 30,
      start: '07:00',
      end: '07:20',
      available: 20,
    })
    const late = unfitText({
      kind: 'morning',
      work: 30,
      start: '07:00',
      end: '07:25',
      available: 25,
    })
    expect(describedByText(driveField('Måndag'), early)).toBeDefined()
    expect(describedByText(walkField('Måndag'), late)).toBeUndefined()
    // The other time keeps its quiet line.
    expect(describedByText(walkField('Måndag'), fitLineText(30, '06:55'))).toBeDefined()
  })

  it('says 0 minutes are available when the wake-up time is after the end time, with no validation message', async () => {
    const data = base().withEndTime('morning', 'mon', '07:30').withWake('mon', '07:40').build()
    const { storage } = await startEditing(data)

    expect(
      describedByText(
        walkField('Måndag'),
        unfitText({ kind: 'morning', work: 30, start: '07:40', end: '07:30', available: 0 }),
      ),
    ).toBeDefined()
    expect(wakeField('Måndag')).not.toHaveAttribute('aria-invalid', 'true')
    expect(readPersonData(storage).morning.days[MON]?.wake).toBe('07:40')
  })

  it('never blocks: an end time that does not fit is saved', async () => {
    const data = base().withEndTime('morning', 'mon', '07:30').withWake('mon', '07:15').build()
    const { storage } = await startEditing(data)

    changeTime(walkField('Måndag'), '07:20')

    expect(readPersonData(storage).morning.days[MON]?.walk).toBe('07:20')
  })

  it('never blocks: a wake-up time that makes the morning not fit is saved', async () => {
    const { storage } = await startEditing(base().withEndTime('morning', 'mon', '07:30').build())

    changeTime(wakeField('Måndag'), '07:25')

    expect(readPersonData(storage).morning.days[MON]?.wake).toBe('07:25')
  })

  it('never blocks: steps can be added when nothing fits', async () => {
    const { user } = await startEditing(tight())

    expect(screen.getByRole('button', { name: '+ Lägg till' })).toBeEnabled()
    await user.click(stepButton(/Frukost/))
    expect(screen.getByRole('dialog', { name: EDIT_STEP_TITLE })).toBeInTheDocument()
  })

  it('is shown on the afternoon tab against 13:00', async () => {
    const steps = [aStep().withMinutes(15).build(), aStep().withMinutes(20).build()]
    const data = aPersonData()
      .withSteps('afternoon', steps)
      .withEndTime('afternoon', 'tue', '13:20')
      .build()
    await startEditing(data, 'Eftermiddag')

    const text = unfitText({
      kind: 'afternoon',
      work: 35,
      start: '13:00',
      end: '13:20',
      available: 20,
    })
    expect(describedByText(dayField('Tisdag'), text)).toBeDefined()
  })

  it('is shown on the evening tab against 19:00', async () => {
    const data = aPersonData()
      .withSteps('evening', [aStep().withMinutes(30).build()])
      .withEndTime('evening', 'sun', '19:20')
      .build()
    await startEditing(data, 'Kväll')

    const text = unfitText({
      kind: 'evening',
      work: 30,
      start: '19:00',
      end: '19:20',
      available: 20,
    })
    expect(describedByText(dayField('Söndag'), text)).toBeDefined()
  })
})

describe('the notice at the top of the tab (92)', () => {
  const week = () =>
    base()
      .withEndTime('morning', ['mon', 'tue', 'thu'], '07:30')
      .withWake('mon', '06:30')
      .withWake('tue', '07:15')
      .withWake('thu', '07:20')
      .build()

  it('names the weekdays that do not fit', async () => {
    await startEditing(week())

    expect(tabNotice([1, 3])).toBeInTheDocument()
  })

  it('is above the steps and above the times', async () => {
    await startEditing(week())

    const notice = tabNotice([1, 3])
    if (notice === null) throw new Error('the tab notice is missing')
    expect(follows(notice, stepButton(/Strumpor/))).toBe(true)
    expect(follows(notice, screen.getByRole('group', { name: 'Tider' }))).toBe(true)
  })

  it('moves focus to "Tider" when it is pressed', async () => {
    const { user } = await startEditing(week())
    const notice = tabNotice([1, 3])
    if (notice === null) throw new Error('the tab notice is missing')

    await user.click(notice)

    const group = screen.getByRole('group', { name: 'Tider' })
    expect(document.activeElement).not.toBe(document.body)
    expect(group.contains(document.activeElement)).toBe(true)
  })

  it('disappears as soon as everything fits', async () => {
    await startEditing(week())

    changeTime(wakeField('Tisdag'), '06:30')
    expect(tabNotice([1, 3])).not.toBeInTheDocument()
    expect(tabNotice([3])).toBeInTheDocument()

    changeTime(wakeField('Torsdag'), '06:30')
    expect(tabNotice([3])).not.toBeInTheDocument()
    expect(firstButtonOfPanel().closest('li')).not.toBeNull()
  })

  it('is not there when everything fits', async () => {
    await startEditing(
      base().withEndTime('morning', 'all', '07:30').withWake('all', '06:30').build(),
    )

    // The first thing to press in the tab is a step row, not a notice.
    expect(firstButtonOfPanel().closest('li')).not.toBeNull()
  })

  it('is not there when no weekday has an end time', async () => {
    await startEditing(base().withWake('all', '07:29').build())

    expect(firstButtonOfPanel().closest('li')).not.toBeNull()
  })

  it('belongs to its tab: the afternoon tab does not name the weekdays of the morning', async () => {
    const { user } = await startEditing(week())
    expect(tabNotice([1, 3])).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Eftermiddag' }))

    expect(tabNotice([1, 3])).not.toBeInTheDocument()
  })

  it('names the weekdays of the afternoon on the afternoon tab', async () => {
    const steps = [aStep().withMinutes(15).build(), aStep().withMinutes(20).build()]
    const data = aPersonData()
      .withSteps('afternoon', steps)
      .withEndTime('afternoon', ['wed', 'fri'], '13:20')
      .build()
    await startEditing(data, 'Eftermiddag')

    expect(tabNotice([2, 4])).toBeInTheDocument()
  })
})

describe('the wake-up time is for the fit check only (95)', () => {
  const data = () =>
    base().withEndTime('morning', 'mon', '07:30').withWake('mon', '06:41').withWake('tue', '06:41')

  it('is not shown in the Nu view', () => {
    startApp({ now: at('mon', '07:00'), data: data().build() })

    expect(screen.getByRole('region', { name: 'Nu' })).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('06:41')
  })

  it('is not shown in the rest view', () => {
    startApp({ now: at('mon', '12:00'), data: data().build() })

    expect(screen.queryByRole('region', { name: 'Nu' })).not.toBeInTheDocument()
    expect(document.body.textContent).not.toContain('06:41')
  })

  it('does not move the opening of the morning window: it is open at 05:00', () => {
    startApp({ now: at('mon', '05:00'), data: data().build() })

    expect(screen.getByRole('region', { name: 'Nu' })).toBeInTheDocument()
  })

  it('does not change the end time that the Nu view shows', () => {
    startApp({ now: at('mon', '07:00'), data: data().build() })

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('07:30')
  })
})
