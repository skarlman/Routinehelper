import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { COPY_MONDAY_LABEL, UNDO_LABEL } from '@/domain/copy'
import { aPerson, aPersonData, at } from '@/test/builders'
import { readPersonData, restoreEnvironment, startApp } from '@/test/render-app'

afterEach(restoreEnvironment)

const SAM_ID = 'person-2'
const alexData = () =>
  aPersonData()
    .withEndTime('morning', 'mon', '07:30')
    .withEndTime('morning', 'tue', '06:50')
    .build()
const samData = () =>
  aPersonData()
    .withEndTime('morning', 'mon', '08:00')
    .withEndTime('morning', 'tue', '08:10')
    .build()

describe('an undo and a person switch (53, 54, review)', () => {
  it("offers no undo of the first person's action once another person is current", async () => {
    const { user, storage } = startApp({
      now: at('mon', '12:00'),
      people: [
        { person: aPerson().build(), data: alexData() },
        { person: aPerson().withId(SAM_ID).withName('Sam').build(), data: samData() },
      ],
    })
    await user.click(screen.getByRole('button', { name: 'Inställningar' }))
    await user.click(screen.getByRole('button', { name: COPY_MONDAY_LABEL }))
    expect(screen.getByRole('button', { name: UNDO_LABEL })).toBeInTheDocument()

    const settings = within(screen.getByRole('region', { name: 'Inställningar' }))
    await user.click(settings.getByRole('button', { name: 'Sam' }))

    expect(screen.queryByRole('button', { name: UNDO_LABEL })).not.toBeInTheDocument()
    expect(readPersonData(storage, SAM_ID)).toEqual(samData())
  })
})
