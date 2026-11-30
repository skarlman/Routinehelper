import { screen, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { DONE_LABEL } from '@/domain/copy'
import { KEYS } from '@/ports/storage'
import { aPersonData, at, TEST_PERSON_ID } from '@/test/builders'
import {
  advance,
  changeTime,
  readPersonData,
  replaceValue,
  restoreEnvironment,
  startPreviewApp,
  webKeys,
  type StartOptions,
} from '@/test/render-app'

afterEach(restoreEnvironment)

const WEDNESDAY_10 = at('wed', '10:00')

/** Real time is Wednesday 10:00 (rest view); Monday has a morning with end time 07:30. */
const mondayMorning = () => aPersonData().withEndTime('morning', 'mon', '07:30').build()

/** Morning and afternoon occur on Thursday only; no evening anywhere. */
const thursdayData = () =>
  aPersonData()
    .withEndTime('morning', 'thu', '07:30')
    .withEndTime('afternoon', 'thu', '17:00')
    .build()

function start(overrides: Partial<StartOptions> = {}) {
  return startPreviewApp({ now: WEDNESDAY_10, data: mondayMorning(), ...overrides })
}

async function openPanel(user: UserEvent) {
  await user.click(screen.getByRole('button', { name: 'Förhandsvisning' }))
}

async function moveClock(user: UserEvent, day: string, time: string) {
  await user.selectOptions(screen.getByRole('combobox', { name: 'Veckodag' }), day)
  changeTime(screen.getByLabelText('Klockslag'), time)
}

const jump = (name: string) =>
  within(screen.getByRole('group', { name: 'Hoppa till' })).getByRole('button', { name })

describe('the panel (129)', () => {
  it('starts closed and opens when "Förhandsvisning" is pressed', async () => {
    const { user } = start()
    const toggle = screen.getByRole('button', { name: 'Förhandsvisning' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('combobox', { name: 'Veckodag' })).not.toBeInTheDocument()

    await user.click(toggle)

    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('combobox', { name: 'Veckodag' })).toBeInTheDocument()
  })

  it('closes again when "Förhandsvisning" is pressed a second time', async () => {
    const { user } = start()
    await openPanel(user)

    await openPanel(user)

    expect(screen.getByRole('button', { name: 'Förhandsvisning' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(screen.queryByRole('combobox', { name: 'Veckodag' })).not.toBeInTheDocument()
  })

  it('offers a weekday picker with Måndag to Söndag and a time field', async () => {
    const { user } = start()

    await openPanel(user)

    const options = within(screen.getByRole('combobox', { name: 'Veckodag' })).getAllByRole(
      'option',
    )
    expect(options.map((option) => option.textContent)).toEqual([
      'Måndag',
      'Tisdag',
      'Onsdag',
      'Torsdag',
      'Fredag',
      'Lördag',
      'Söndag',
    ])
    expect(screen.getByLabelText('Klockslag')).toHaveAttribute('type', 'time')
  })

  it('offers "Följ riktig tid", the quick jumps and "Börja om"', async () => {
    const { user } = start()

    await openPanel(user)

    expect(screen.getByRole('button', { name: 'Följ riktig tid' })).toBeInTheDocument()
    for (const name of ['Morgon', 'Eftermiddag', 'Kväll', 'Vila']) {
      expect(jump(name)).toBeInTheDocument()
    }
    expect(screen.getByRole('button', { name: 'Börja om' })).toBeInTheDocument()
  })

  it('has no direction picker any more (129)', async () => {
    const { user } = start()

    await openPanel(user)

    expect(screen.getByRole('button', { name: 'Börja om' })).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: 'Riktning' })).not.toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: 'Skog' })).not.toBeInTheDocument()
  })

  it('is not modal: the app stays available while the panel is open', async () => {
    const { user } = start()

    await openPanel(user)

    expect(screen.getByRole('main')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Inställningar' })).toBeInTheDocument()
  })
})

describe('moving the clock (130)', () => {
  it('shows Monday morning at 07:00 when Måndag and 07:00 are chosen on a Wednesday', async () => {
    const { user } = start()
    expect(screen.getByText('Ingen rutin just nu 🌿')).toBeInTheDocument()
    await openPanel(user)

    await moveClock(user, 'Måndag', '07:00')

    expect(
      screen.getByRole('heading', { level: 1, name: 'Morgon · Iväg 07:30' }),
    ).toBeInTheDocument()
    expect(screen.getByText('30 min kvar')).toBeInTheDocument()
  })

  it('keeps time running from the chosen moment', async () => {
    const { user } = start()
    await openPanel(user)
    await moveClock(user, 'Måndag', '07:00')

    advance(60_000)

    expect(screen.getByText('29 min kvar')).toBeInTheDocument()
  })

  it('returns to the real time when "Följ riktig tid" is pressed', async () => {
    const { user } = start()
    await openPanel(user)
    await moveClock(user, 'Måndag', '07:00')
    expect(screen.getByText('30 min kvar')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Följ riktig tid' }))

    expect(screen.getByRole('heading', { level: 1, name: 'Hej, Alex 🌿' })).toBeInTheDocument()
    expect(screen.queryByText('30 min kvar')).not.toBeInTheDocument()
  })
})

describe('quick jumps (131)', () => {
  it('jumps to 30 minutes before the morning end time', async () => {
    const { user } = start({ data: thursdayData() })
    await openPanel(user)

    await user.click(jump('Morgon'))

    expect(
      screen.getByRole('heading', { level: 1, name: 'Morgon · Iväg 07:30' }),
    ).toBeInTheDocument()
    expect(screen.getByText('30 min kvar')).toBeInTheDocument()
  })

  it('jumps to 30 minutes before the afternoon end time', async () => {
    const { user } = start({ data: thursdayData() })
    await openPanel(user)

    await user.click(jump('Eftermiddag'))

    expect(
      screen.getByRole('heading', { level: 1, name: 'Eftermiddag · Klart 17:00' }),
    ).toBeInTheDocument()
    expect(screen.getByText('30 min kvar')).toBeInTheDocument()
  })

  it('jumps to 30 minutes before the evening end time', async () => {
    const data = aPersonData().withEndTime('evening', 'thu', '20:30').build()
    const { user } = start({ data })
    await openPanel(user)

    await user.click(jump('Kväll'))

    expect(
      screen.getByRole('heading', { level: 1, name: 'Kväll · Släck 20:30' }),
    ).toBeInTheDocument()
    expect(screen.getByText('30 min kvar')).toBeInTheDocument()
  })

  it('jumps to the rest view at night with Vila', async () => {
    const { user } = start({ data: thursdayData() })
    await openPanel(user)
    await user.click(jump('Morgon'))

    await user.click(jump('Vila'))

    expect(screen.getByRole('heading', { level: 1, name: 'God natt, Alex 🌙' })).toBeInTheDocument()
    expect(screen.getByText('Ingen rutin just nu 🌿')).toBeInTheDocument()
  })

  it('disables the jump of a routine that occurs on no day', async () => {
    const { user } = start({ data: thursdayData() })

    await openPanel(user)

    expect(jump('Kväll')).toBeDisabled()
    expect(jump('Morgon')).toBeEnabled()
    expect(jump('Eftermiddag')).toBeEnabled()
    expect(jump('Vila')).toBeEnabled()
  })

  it('disables the jump of a routine that has an end time but no steps', async () => {
    const data = thursdayData()
    data.afternoon.steps = []
    const { user } = start({ data })

    await openPanel(user)

    expect(jump('Eftermiddag')).toBeDisabled()
  })
})

describe('surviving a reload (132)', () => {
  it('keeps the moved clock after a reload', async () => {
    const { user, reload } = start()
    await openPanel(user)
    await moveClock(user, 'Måndag', '07:00')

    reload()

    expect(
      screen.getByRole('heading', { level: 1, name: 'Morgon · Iväg 07:30' }),
    ).toBeInTheDocument()
    expect(screen.getByText('30 min kvar')).toBeInTheDocument()
  })
})

describe('"Börja om" (133)', () => {
  /** Moves the clock and edits a step text, so there is something to erase. */
  async function startEdited() {
    const started = start()
    started.storage.web.setItem('rutin:backup:1', 'old backup')
    const { user } = started
    await openPanel(user)
    await moveClock(user, 'Måndag', '07:00')
    await user.click(screen.getByRole('button', { name: 'Inställningar' }))
    await user.click(screen.getByRole('button', { name: /^Klä på dig/ }))
    await replaceValue(user, screen.getByRole('textbox', { name: 'Text' }), 'Ta på kläder')
    await user.click(screen.getByRole('button', { name: DONE_LABEL }))
    await user.click(screen.getByRole('button', { name: 'Tillbaka' }))
    return started
  }

  it('asks "Radera allt?" with Ja, radera and Avbryt instead of the Börja om button', async () => {
    const { user } = await startEdited()

    await user.click(screen.getByRole('button', { name: 'Börja om' }))

    expect(screen.getByText('Radera allt?')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ja, radera' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Avbryt' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Börja om' })).not.toBeInTheDocument()
  })

  it('keeps all data when Avbryt is pressed', async () => {
    const { user, storage } = await startEdited()
    await user.click(screen.getByRole('button', { name: 'Börja om' }))

    await user.click(screen.getByRole('button', { name: 'Avbryt' }))

    expect(screen.queryByText('Radera allt?')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Börja om' })).toBeInTheDocument()
    expect(readPersonData(storage).morning.steps[0]?.text).toBe('Ta på kläder')
    expect(
      screen.getByRole('heading', { level: 1, name: 'Morgon · Iväg 07:30' }),
    ).toBeInTheDocument()
  })

  it('removes the edited data and every other rutin: key when Ja, radera is pressed', async () => {
    const { user, storage } = await startEdited()
    await user.click(screen.getByRole('button', { name: 'Börja om' }))

    await user.click(screen.getByRole('button', { name: 'Ja, radera' }))

    expect(storage.web.getItem(KEYS.person(TEST_PERSON_ID))).toBeNull()
    expect(storage.web.getItem('rutin:backup:1')).toBeNull()
    expect(webKeys(storage).filter((key) => key.startsWith('rutin:v1:person:'))).toEqual([])
  })

  it('shows the welcome screen in akvarell after Ja, radera (129)', async () => {
    const { user } = await startEdited()
    await user.click(screen.getByRole('button', { name: 'Börja om' }))

    await user.click(screen.getByRole('button', { name: 'Ja, radera' }))

    expect(screen.getByRole('heading', { name: 'Välkommen! 🌿' })).toBeInTheDocument()
    expect(document.documentElement).toHaveAttribute('data-direction', 'akvarell')
    expect(screen.queryByText('30 min kvar')).not.toBeInTheDocument()
  })
})
