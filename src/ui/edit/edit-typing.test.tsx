import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ADD_STEP_LABEL, DONE_LABEL, EDIT_STEP_TITLE, OWN_STEP_LABEL } from '@/domain/copy'
import { aPersonData, at } from '@/test/builders'
import { readPersonData, restoreEnvironment, startApp } from '@/test/render-app'

afterEach(restoreEnvironment)

/** Opens the editing screen on the morning tab with the sheet of "Klä på dig" (👕, 5 min) open. */
async function startWithStepOpen() {
  const started = startApp({
    now: at('mon', '07:07'),
    data: aPersonData().withEndTime('morning', 'mon', '07:30').build(),
  })
  await started.user.click(screen.getByRole('button', { name: 'Inställningar' }))
  await started.user.click(screen.getByRole('button', { name: /^Klä på dig/ }))
  return started
}

const firstStep = (storage: Parameters<typeof readPersonData>[0]) =>
  readPersonData(storage).morning.steps[0]

describe('typing the way a child does', () => {
  it('keeps the old minutes when a number is typed that ends up too large', async () => {
    const { user, storage } = await startWithStepOpen()
    const minutes = screen.getByRole('spinbutton', { name: 'Minuter' })

    await user.clear(minutes)
    await user.type(minutes, '90')
    await user.tab()

    expect(firstStep(storage)?.minutes).toBe(5)
    expect(minutes).toHaveValue(5)
  })

  it('keeps the old text when the typed text ends up longer than 30 characters', async () => {
    const { user, storage } = await startWithStepOpen()
    const text = screen.getByRole('textbox', { name: 'Text' })

    await user.type(text, ' och alla de varma strumporna')
    await user.tab()

    expect(firstStep(storage)?.text).toBe('Klä på dig')
    expect(text).toHaveValue('Klä på dig')
  })

  it('still saves a valid change that is typed character by character', async () => {
    const { user, storage } = await startWithStepOpen()
    const minutes = screen.getByRole('spinbutton', { name: 'Minuter' })

    await user.clear(minutes)
    await user.type(minutes, '12')
    await user.tab()

    expect(firstStep(storage)?.minutes).toBe(12)
  })

  it('replaces the emoji when a new one is picked without deleting the old one', async () => {
    const { user, storage } = await startWithStepOpen()
    const emoji = screen.getByRole('textbox', { name: 'Emoji' })

    await user.click(emoji)
    await user.paste('🥞')

    expect(emoji).toHaveValue('🥞')
    expect(emoji).not.toHaveAttribute('aria-invalid', 'true')
    expect(firstStep(storage)?.emoji).toBe('🥞')
  })

  it('replaces the placeholder text of a new step when the user just starts typing', async () => {
    const { user, storage } = await startWithStepOpen()

    await user.click(
      within(screen.getByRole('dialog', { name: EDIT_STEP_TITLE })).getByRole('button', {
        name: DONE_LABEL,
      }),
    )
    await user.click(screen.getByRole('button', { name: ADD_STEP_LABEL }))
    await user.click(screen.getByRole('button', { name: OWN_STEP_LABEL }))
    await user.keyboard('Mata katten')

    expect(readPersonData(storage).morning.steps.at(-1)?.text).toBe('Mata katten')
  })
})
