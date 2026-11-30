import { act, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ONLY_TODAY_LABEL, REMOVE_LABEL, removeLabel, UNDO_LABEL } from '@/domain/copy'
import { aPersonData, aSession, aStep, at, sessionKey } from '@/test/builders'
import { advance, readSession, restoreEnvironment, startApp } from '@/test/render-app'

afterEach(restoreEnvironment)

const MINUTE = 60_000
const key = sessionKey('mon', 'morning')

describe('findings of the phase D code review', () => {
  it('closes the "Bara idag" sheet layer when the window closes under it (111)', async () => {
    const started = startApp({
      now: at('mon', '08:29'),
      data: aPersonData().withEndTime('morning', 'mon', '07:30').build(),
      session: aSession(key, ['m1']),
    })
    await started.user.click(screen.getByRole('button', { name: ONLY_TODAY_LABEL }))
    expect(started.history.entries).toEqual(['sheet'])

    // The morning closes at 08:30: the rest view takes over.
    advance(2 * MINUTE)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(started.history.entries).toEqual([])
    expect(readSession(started.storage)).toBeNull()
    act(() => {
      started.history.back()
    })
    expect(started.history.exits).toBe(1)
  })

  it('brings back the check-off when the removed step was the only one of today (79)', async () => {
    const only = aStep().withId('only').withText('Enda steget').build()
    const { user, storage } = startApp({
      now: at('mon', '07:07'),
      data: aPersonData()
        .withEndTime('morning', 'mon', '07:30')
        .withSteps('morning', [only])
        .build(),
      session: aSession(key, ['only']),
    })
    await user.click(screen.getByRole('button', { name: 'Inställningar' }))
    await user.click(screen.getAllByRole('button', { name: /^Enda steget/ })[0] as HTMLElement)
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: REMOVE_LABEL }))
    await user.click(screen.getByRole('button', { name: 'Tillbaka' }))

    await user.click(screen.getByRole('button', { name: UNDO_LABEL }))

    expect(readSession(storage)?.checked).toContain('only')
    expect(screen.getByRole('checkbox', { name: /Enda steget/ })).toBeChecked()
  })

  it('moves focus to "+ Bara idag" when a temporary step is removed with its button (59)', async () => {
    const extra = aStep().withId('x').withText('Rita klart').build()
    const { user } = startApp({
      now: at('mon', '07:00'),
      data: aPersonData().withEndTime('morning', 'mon', '07:30').build(),
      session: { ...aSession(key), extraSteps: [extra] },
    })

    await user.click(screen.getByRole('button', { name: removeLabel('Rita klart') }))

    expect(screen.getByRole('button', { name: ONLY_TODAY_LABEL })).toHaveFocus()
  })
})
