import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { DONE_LABEL, EDIT_STEP_TITLE } from '@/domain/copy'
import { aPersonData, aStep, at } from '@/test/builders'
import {
  changeTime,
  follows,
  readPersonData,
  readSettings,
  restoreEnvironment,
  startApp,
  type StartOptions,
} from '@/test/render-app'

afterEach(restoreEnvironment)

const WEEKDAYS = ['Måndag', 'Tisdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lördag', 'Söndag']
const TIME_INPUT = { selector: 'input[type="time"]' }

/** Opens the editing screen on the morning tab (a rest moment, so the first tab is open). */
async function startEditing(options: Omit<StartOptions, 'now'>) {
  const started = startApp({ now: at('mon', '12:00'), ...options })
  await started.user.click(screen.getByRole('button', { name: 'Inställningar' }))
  return started
}

/** The sheet "Ändra steg" that opens when a step row is pressed (criterion 73). */
const sheet = () => within(screen.getByRole('dialog', { name: EDIT_STEP_TITLE }))

const settings = () => within(screen.getByRole('region', { name: 'Inställningar' }))
const times = () => within(screen.getByRole('group', { name: 'Tider' }))
const dayGroup = (day: string) => within(times().getByRole('group', { name: day }))

describe('weekday toggles of a step (81)', () => {
  const data = () =>
    aPersonData()
      .withSteps('morning', [aStep().withId('s').withText('Klä på dig').build()])
      .build()

  it('shows seven toggle buttons named after the weekdays, all pressed for a new step', async () => {
    const { user } = await startEditing({ data: data() })

    await user.click(screen.getByRole('button', { name: /^Klä på dig/ }))

    const row = sheet()
    for (const day of WEEKDAYS) {
      expect(row.getByRole('button', { name: day, pressed: true })).toBeInTheDocument()
    }
    expect(row.getByRole('button', { name: 'Måndag' })).toHaveTextContent('M')
    expect(row.getByRole('button', { name: 'Lördag' })).toHaveTextContent('L')
  })

  it('saves a pressed weekday at once', async () => {
    const { user, storage } = await startEditing({ data: data() })
    await user.click(screen.getByRole('button', { name: /^Klä på dig/ }))
    const row = sheet()

    await user.click(row.getByRole('button', { name: 'Tisdag' }))

    expect(row.getByRole('button', { name: 'Tisdag', pressed: false })).toBeInTheDocument()
    expect(readPersonData(storage).morning.steps[0]?.days).toEqual([
      true,
      false,
      true,
      true,
      true,
      true,
      true,
    ])
  })

  it('keeps the last active weekday on and says that one day is needed', async () => {
    const onlyMonday = aPersonData()
      .withSteps('morning', [aStep().withText('Klä på dig').onDays('mon').build()])
      .build()
    const { user, storage } = await startEditing({ data: onlyMonday })
    await user.click(screen.getByRole('button', { name: /^Klä på dig/ }))
    const row = sheet()

    await user.click(row.getByRole('button', { name: 'Måndag' }))

    expect(row.getByRole('button', { name: 'Måndag', pressed: true })).toBeInTheDocument()
    expect(row.getByText('Välj minst en dag')).toBeInTheDocument()
    expect(readPersonData(storage).morning.steps[0]?.days[0]).toBe(true)
  })

  it('takes the message away when another day is turned on', async () => {
    const onlyMonday = aPersonData()
      .withSteps('morning', [aStep().withText('Klä på dig').onDays('mon').build()])
      .build()
    const { user } = await startEditing({ data: onlyMonday })
    await user.click(screen.getByRole('button', { name: /^Klä på dig/ }))
    const row = sheet()
    await user.click(row.getByRole('button', { name: 'Måndag' }))

    await user.click(row.getByRole('button', { name: 'Tisdag' }))

    expect(row.queryByText('Välj minst en dag')).not.toBeInTheDocument()
  })
})

describe('weekday dots of a step row (82)', () => {
  it('describes a step that is active every day as "Alla dagar"', async () => {
    await startEditing({ data: aPersonData().build() })

    expect(screen.getByRole('button', { name: /^Klä på dig/ })).toHaveAccessibleName(/Alla dagar/)
  })

  it('names the active days of a step that is not active every day', async () => {
    const data = aPersonData()
      .withSteps('morning', [aStep().withText('Gympapåse').onDays('mon', 'tue').build()])
      .build()

    await startEditing({ data })

    expect(screen.getByRole('button', { name: /^Gympapåse/ })).toHaveAccessibleName(/mån, tis/)
  })

  it('follows the toggles', async () => {
    const { user } = await startEditing({ data: aPersonData().build() })
    await user.click(screen.getByRole('button', { name: /^Klä på dig/ }))

    await user.click(sheet().getByRole('button', { name: 'Söndag' }))
    await user.click(sheet().getByRole('button', { name: DONE_LABEL }))

    expect(screen.getByRole('button', { name: /^Klä på dig/ })).toHaveAccessibleName(
      /mån, tis, ons, tors, fre, lör/,
    )
  })
})

describe('morning times (87)', () => {
  const data = () => aPersonData().withEndTime('morning', 'mon', '07:30').build()

  it('has a walking and a ride time field for every weekday', async () => {
    await startEditing({ data: data() })

    for (const day of WEEKDAYS) {
      expect(dayGroup(day).getByLabelText(/Går själv/, TIME_INPUT)).toBeInTheDocument()
      expect(dayGroup(day).getByLabelText(/Skjuts/, TIME_INPUT)).toBeInTheDocument()
    }
    expect(dayGroup('Måndag').getByLabelText(/Går själv/, TIME_INPUT)).toHaveValue('07:30')
    expect(dayGroup('Måndag').getByLabelText(/Skjuts/, TIME_INPUT)).toHaveValue('')
  })

  it('saves the ride time of a weekday', async () => {
    const { storage } = await startEditing({ data: data() })

    changeTime(dayGroup('Måndag').getByLabelText(/Skjuts/, TIME_INPUT), '07:45')

    expect(readPersonData(storage).morning.days[0]).toEqual({
      wake: null,
      walk: '07:30',
      drive: '07:45',
      defaultTransport: 'walk',
    })
  })

  it('refuses a ride time outside the morning and says what is allowed', async () => {
    const { storage } = await startEditing({ data: data() })
    const field = dayGroup('Måndag').getByLabelText(/Skjuts/, TIME_INPUT)

    changeTime(field, '13:10')

    expect(field).toHaveAttribute('aria-invalid', 'true')
    expect(field).toHaveAccessibleDescription('Välj en tid mellan 05:01 och 12:59')
    expect(readPersonData(storage).morning.days[0]?.drive).toBeNull()
  })

  it('offers the choice of standard transport only when both times are set', async () => {
    await startEditing({ data: data() })
    expect(dayGroup('Måndag').queryByRole('radiogroup')).not.toBeInTheDocument()

    changeTime(dayGroup('Måndag').getByLabelText(/Skjuts/, TIME_INPUT), '07:45')

    const standard = within(dayGroup('Måndag').getByRole('radiogroup', { name: /Standard/ }))
    expect(standard.getByRole('radio', { name: /Går själv/ })).toBeChecked()
    expect(standard.getByRole('radio', { name: /Skjuts/ })).not.toBeChecked()
    expect(dayGroup('Tisdag').queryByRole('radiogroup')).not.toBeInTheDocument()
  })

  it('stores the chosen standard transport', async () => {
    const both = aPersonData()
      .withEndTime('morning', 'mon', '07:30')
      .withDrive('mon', '07:45')
      .build()
    const { user, storage } = await startEditing({ data: both })

    await user.click(dayGroup('Måndag').getByRole('radio', { name: /Skjuts/ }))

    expect(readPersonData(storage).morning.days[0]?.defaultTransport).toBe('drive')
    expect(dayGroup('Måndag').getByRole('radio', { name: /Skjuts/ })).toBeChecked()
  })

  it('keeps one time field per weekday for the afternoon', async () => {
    const { user } = await startEditing({ data: data() })

    await user.click(screen.getByRole('tab', { name: 'Eftermiddag' }))

    for (const day of WEEKDAYS) {
      expect(times().getByLabelText(day)).toHaveAttribute('type', 'time')
    }
    expect(times().queryByLabelText(/Skjuts/)).not.toBeInTheDocument()
  })
})

describe('sound switch (69)', () => {
  it('is a switch that is on by default, between "Du" and "Byt person"', async () => {
    await startEditing({ data: aPersonData().build() })

    const sound = settings().getByRole('switch', { name: 'Ljud' })
    expect(sound).toBeChecked()
    expect(follows(settings().getByRole('heading', { name: 'Du' }), sound)).toBe(true)
    expect(follows(sound, settings().getByRole('heading', { name: 'Byt person' }))).toBe(true)
  })

  it('stores that the sound is off, and plays nothing when it is switched off', async () => {
    const { user, storage, sound } = await startEditing({ data: aPersonData().build() })

    await user.click(settings().getByRole('switch', { name: 'Ljud' }))

    expect(settings().getByRole('switch', { name: 'Ljud' })).not.toBeChecked()
    expect(readSettings(storage)?.soundOn).toBe(false)
    expect(sound.played).toEqual([])
  })

  it('plays the step chime once when it is switched on', async () => {
    const { user, storage, sound } = await startEditing({
      data: aPersonData().build(),
      soundOn: false,
    })
    expect(settings().getByRole('switch', { name: 'Ljud' })).not.toBeChecked()

    await user.click(settings().getByRole('switch', { name: 'Ljud' }))

    expect(readSettings(storage)?.soundOn).toBe(true)
    expect(sound.played).toEqual(['step'])
  })

  it('unlocks the sound before the chime that confirms switching it on', async () => {
    const { user, sound } = await startEditing({ data: aPersonData().build(), soundOn: false })
    sound.log.length = 0

    await user.click(settings().getByRole('switch', { name: 'Ljud' }))

    const played = sound.log.indexOf('play:step')
    expect(played).toBeGreaterThan(0)
    expect(sound.log.slice(0, played)).toContain('unlock')
  })

  it('keeps the choice after a reload and for another person', async () => {
    const { user, reload } = await startEditing({ data: aPersonData().build() })
    await user.click(settings().getByRole('switch', { name: 'Ljud' }))

    reload()
    await user.click(screen.getByRole('button', { name: 'Inställningar' }))

    expect(settings().getByRole('switch', { name: 'Ljud' })).not.toBeChecked()
  })
})
