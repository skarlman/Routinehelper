import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { CATALOG } from '@/catalog'
import { textBesidePicture } from '@/domain/art'
import { NO_ROUTINE_TEXT, TIME_UP_TEXT } from '@/domain/copy'
import { greeting } from '@/domain/rest'
import { aPersonData, aStep, at } from '@/test/builders'
import { restoreEnvironment, startApp } from '@/test/render-app'

afterEach(restoreEnvironment)

// Phase G UI review: no emoji after the text under a picture, and the editing list shows the
// same pictures as the Nu view.

const artName = (url: string | null): string | null => /art\/([^/]+)$/.exec(url ?? '')?.[1] ?? null
const imageNames = (root: ParentNode = document.body) =>
  Array.from(root.querySelectorAll('img')).map((image) => artName(image.getAttribute('src')))

const entry = (id: string) => {
  const found = CATALOG.find((candidate) => candidate.id === id)
  if (found === undefined) throw new Error(`No catalog entry ${id}`)
  return found
}
const mondayMorning = () => aPersonData().withEndTime('morning', 'mon', '07:30')

describe('the time-up text', () => {
  it('has no emoji at the end when the picture is shown', () => {
    startApp({
      now: at('mon', '07:45'),
      data: mondayMorning().build(),
      art: ['timeup-morning.webp'],
    })

    expect(screen.getByText(textBesidePicture(TIME_UP_TEXT.morning))).toBeInTheDocument()
    expect(screen.queryByText(TIME_UP_TEXT.morning)).not.toBeInTheDocument()
  })

  it('keeps its emoji when there is no picture', () => {
    startApp({ now: at('mon', '07:45'), data: mondayMorning().build(), art: [] })

    expect(screen.getByText(TIME_UP_TEXT.morning)).toBeInTheDocument()
  })
})

describe('the rest view', () => {
  const noon = at('mon', '12:00')

  it('has no emoji at the end of the greeting or the text when the picture is shown', () => {
    startApp({ now: noon, art: ['rest-day.webp'] })

    const heading = screen.getByRole('heading', { level: 1 })
    expect(heading.textContent).not.toMatch(/\p{Extended_Pictographic}/u)
    expect(heading.textContent).toMatch(/\p{L}/u)
    expect(screen.getByText(textBesidePicture(NO_ROUTINE_TEXT))).toBeInTheDocument()
    expect(screen.queryByText(NO_ROUTINE_TEXT)).not.toBeInTheDocument()
  })

  it('keeps the emoji when there is no picture', () => {
    startApp({ now: noon, art: [] })

    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(
      /\p{Extended_Pictographic}/u,
    )
    expect(screen.getByText(NO_ROUTINE_TEXT)).toBeInTheDocument()
    // The greeting itself is unchanged in the domain.
    expect(greeting(noon, 'Alex')).toMatch(/\p{Extended_Pictographic}/u)
  })
})

describe('the editing list', () => {
  const data = () =>
    mondayMorning()
      .withSteps('morning', [
        aStep()
          .withId('c1')
          .withEmoji(entry('morning-get-up').emoji)
          .withText(entry('morning-get-up').text)
          .withCatalogId('morning-get-up')
          .build(),
        aStep().withId('c2').withEmoji('🧸').withText('Gosedjuret').build(),
      ])
      .build()
  const rowOf = (text: string): HTMLElement => {
    const row = within(screen.getByRole('tabpanel')).getByText(text).closest('li')
    if (row === null) throw new Error(`"${text}" is not in a list item`)
    return row
  }

  it('shows the picture of a catalog step instead of its emoji', async () => {
    const { user } = startApp({
      now: at('mon', '07:00'),
      data: data(),
      art: ['step-morning-get-up.webp'],
    })
    await user.click(screen.getByRole('button', { name: 'Inställningar' }))

    const row = rowOf(entry('morning-get-up').text)
    expect(imageNames(row)).toEqual(['step-morning-get-up.webp'])
    expect(within(row).queryByText(entry('morning-get-up').emoji)).not.toBeInTheDocument()
  })

  it('shows the emoji of a step without a picture', async () => {
    const { user } = startApp({
      now: at('mon', '07:00'),
      data: data(),
      art: ['step-morning-get-up.webp'],
    })
    await user.click(screen.getByRole('button', { name: 'Inställningar' }))

    const row = rowOf('Gosedjuret')
    expect(imageNames(row)).toEqual([])
    expect(within(row).getByText('🧸')).toBeInTheDocument()
  })
})
