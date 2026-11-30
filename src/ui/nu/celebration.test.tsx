import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { aPersonData, aSession, at, sessionKey } from '@/test/builders'
import {
  advance,
  restoreEnvironment,
  startApp,
  stubReducedMotion,
  type StartOptions,
} from '@/test/render-app'

afterEach(restoreEnvironment)

const CELEBRATION = 'Allt klart! Bra jobbat 🌟'

const mondayMorning = () => aPersonData().withEndTime('morning', 'mon', '07:30').build()
const allButLast = () => aSession(sessionKey('mon', 'morning'), ['m1'])
const allDone = () => aSession(sessionKey('mon', 'morning'), ['m1', 'm2'])

function startAllButLast(overrides: Partial<StartOptions> = {}) {
  return startApp({
    now: at('mon', '07:07'),
    data: mondayMorning(),
    session: allButLast(),
    ...overrides,
  })
}

const confetti = () => screen.queryByRole('img', { name: 'Konfetti', hidden: true })

describe('celebration (50)', () => {
  it('replaces the timer and the Nu card with the celebration when the last step is checked', async () => {
    const { user } = startAllButLast()

    await user.click(screen.getByRole('button', { name: 'Klart ✓' }))

    expect(screen.getByRole('heading', { level: 2, name: CELEBRATION })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Nu' })).not.toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /kvar/ })).not.toBeInTheDocument()
  })

  it('keeps the whole list visible below the celebration, all checked', async () => {
    const { user } = startAllButLast()

    await user.click(screen.getByRole('button', { name: 'Klart ✓' }))

    expect(screen.getByRole('checkbox', { name: 'Klä på dig' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Ät frukost' })).toBeChecked()
  })

  it('brings the Nu card back when a row is unchecked', async () => {
    const { user } = startApp({
      now: at('mon', '07:07'),
      data: mondayMorning(),
      session: allDone(),
    })
    expect(screen.getByRole('heading', { level: 2, name: CELEBRATION })).toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: 'Klä på dig' }))

    expect(screen.queryByRole('heading', { name: CELEBRATION })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Nu' })).toHaveTextContent('Klä på dig')
  })

  it('stays after the end time instead of the calm time-up text', () => {
    startApp({ now: at('mon', '07:45'), data: mondayMorning(), session: allDone() })

    expect(screen.getByRole('heading', { level: 2, name: CELEBRATION })).toBeInTheDocument()
    expect(screen.queryByText('Dags att gå 🎒')).not.toBeInTheDocument()
  })

  it('stays until the window closes and then gives way to the rest view', () => {
    startApp({
      now: new Date(at('mon', '08:29').getTime() + 30_000),
      data: mondayMorning(),
      session: allDone(),
    })
    expect(screen.getByRole('heading', { level: 2, name: CELEBRATION })).toBeInTheDocument()

    advance(60_000)

    expect(screen.queryByRole('heading', { name: CELEBRATION })).not.toBeInTheDocument()
    expect(screen.getByText('Ingen rutin just nu 🌿')).toBeInTheDocument()
  })

  it('moves focus to the celebration heading when the last step is checked in the Nu view (34)', async () => {
    const { user } = startAllButLast()

    await user.click(screen.getByRole('button', { name: 'Klart ✓' }))

    expect(screen.getByRole('heading', { level: 2, name: CELEBRATION })).toHaveFocus()
  })
})

describe('confetti (51, 52)', () => {
  it('plays right after the last step is checked in the Nu view', async () => {
    stubReducedMotion(false)
    const { user } = startAllButLast()
    expect(confetti()).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Klart ✓' }))

    expect(confetti()).toBeInTheDocument()
  })

  it('is gone after 2.5 seconds', async () => {
    stubReducedMotion(false)
    const { user } = startAllButLast()
    await user.click(screen.getByRole('button', { name: 'Klart ✓' }))

    advance(2500)

    expect(confetti()).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: CELEBRATION })).toBeInTheDocument()
  })

  it('does not play when the app is reloaded in the all-done state', () => {
    stubReducedMotion(false)
    startApp({ now: at('mon', '07:07'), data: mondayMorning(), session: allDone() })

    expect(screen.getByRole('heading', { level: 2, name: CELEBRATION })).toBeInTheDocument()
    expect(confetti()).not.toBeInTheDocument()
  })

  it('does not play when the celebration is reloaded right after the last check-off', async () => {
    stubReducedMotion(false)
    const { user, reload } = startAllButLast()
    await user.click(screen.getByRole('button', { name: 'Klart ✓' }))

    reload()

    expect(screen.getByRole('heading', { level: 2, name: CELEBRATION })).toBeInTheDocument()
    expect(confetti()).not.toBeInTheDocument()
  })

  it('does not play when coming back from editing', async () => {
    stubReducedMotion(false)
    const { user } = startApp({
      now: at('mon', '07:07'),
      data: mondayMorning(),
      session: allDone(),
    })

    await user.click(screen.getByRole('button', { name: 'Inställningar' }))
    await user.click(screen.getByRole('button', { name: 'Tillbaka' }))

    expect(screen.getByRole('heading', { level: 2, name: CELEBRATION })).toBeInTheDocument()
    expect(confetti()).not.toBeInTheDocument()
  })

  it('does not play when the user prefers reduced motion', async () => {
    stubReducedMotion(true)
    const { user } = startAllButLast()

    await user.click(screen.getByRole('button', { name: 'Klart ✓' }))

    expect(screen.getByRole('heading', { level: 2, name: CELEBRATION })).toBeInTheDocument()
    expect(confetti()).not.toBeInTheDocument()
  })
})
